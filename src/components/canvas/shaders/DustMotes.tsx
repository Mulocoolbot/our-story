'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useZoneActive } from '@/components/canvas/VisibilityZone';

export interface DustLightVolume {
  center: [number, number, number];
  radius: number;
  height: number;
}

export interface DustMotesProps {
  count?: number;
  bounds?: [number, number, number];
  position?: [number, number, number];
  color?: string;
  opacity?: number;
  lightVolumes?: readonly DustLightVolume[];
  active?: boolean;
  name?: string;
}

const NOOP_RAYCAST = () => null;
const MAX_LIGHT_VOLUMES = 6;
const MIN_PARTICLE_COUNT = 90;
const MAX_PARTICLE_COUNT = 140;
const DEFAULT_DUST_COLOR = '#F7E7CE';

const VERTEX_SHADER = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  attribute float aDriftFreq;

  uniform float uTime;
  uniform vec3 uBounds;
  uniform float uPixelRatio;

  varying vec3 vWorldPos;
  varying float vBoundsFade;
  varying float vBokehFade;
  varying float vGlintPhase;
  varying float vSoftness;

  void main() {
    vec3 halfB = max(uBounds * 0.5, vec3(0.001));
    float t = uTime * aDriftFreq + aPhase;

    // Multi-axis layered sinusoidal drift mimicking calm indoor Brownian/curl motion
    vec3 drift;
    drift.x =
      sin(t * 0.72 + position.y * 0.55) * 0.24 +
      cos(t * 0.31 + aPhase * 1.7) * 0.14;
    drift.y =
      sin(t * 0.43 + position.x * 0.48 + 1.3) * 0.16 +
      uTime * (0.018 + aDriftFreq * 0.025);
    drift.z =
      cos(t * 0.61 + position.x * 0.42 + 0.7) * 0.24 +
      sin(t * 0.27 + aPhase * 2.1) * 0.14;

    vec3 localPos = mod(position + drift + halfB, uBounds) - halfB;

    vec3 normAbs = abs(localPos) / halfB;
    float fadeX = 1.0 - smoothstep(0.76, 1.0, normAbs.x);
    float fadeY = 1.0 - smoothstep(0.76, 1.0, normAbs.y);
    float fadeZ = 1.0 - smoothstep(0.76, 1.0, normAbs.z);
    vBoundsFade = fadeX * fadeY * fadeZ;

    vec4 worldPos = modelMatrix * vec4(localPos, 1.0);
    vWorldPos = worldPos.xyz;

    vec4 mvPosition = viewMatrix * worldPos;
    float camDist = length(mvPosition.xyz);

    // Near-field lens bokeh: gently expand & soften motes close to camera
    float bokehFactor = 1.0 - smoothstep(0.28, 1.2, camDist);
    vBokehFade = smoothstep(0.22, 1.2, camDist);
    vSoftness = mix(6.5, 3.6, bokehFactor);

    vGlintPhase = uTime * (0.45 + aDriftFreq * 0.6) + aPhase * 2.3;

    float sizePx =
      aScale *
      (1.0 + bokehFactor * 0.65) *
      ((34.0 * uPixelRatio) / max(camDist, 0.55));
    gl_PointSize = clamp(sizePx, 1.5, 18.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform int uLightVolumeCount;
  uniform vec4 uLightVolumePosRadius[6];
  uniform float uLightVolumeHeight[6];

  varying vec3 vWorldPos;
  varying float vBoundsFade;
  varying float vBokehFade;
  varying float vGlintPhase;
  varying float vSoftness;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float distSq = dot(centered, centered);
    if (distSq > 0.25) {
      discard;
    }

    float radialDist = sqrt(distSq);
    float gaussian = exp(-distSq * vSoftness) * smoothstep(0.5, 0.26, radialDist);

    float inLightFactor = 0.0;
    if (uLightVolumeCount > 0) {
      for (int i = 0; i < 6; i++) {
        if (i >= uLightVolumeCount) {
          break;
        }
        vec4 vol = uLightVolumePosRadius[i];
        float halfH = max(uLightVolumeHeight[i] * 0.5, 0.05);
        vec3 delta = vWorldPos - vol.xyz;

        float verticalNorm = clamp((halfH - delta.y) / (halfH * 2.0), 0.0, 1.0);
        float taperedRadius = max(vol.w * mix(0.78, 1.18, verticalNorm), 0.05);

        float radialNorm = length(delta.xz) / taperedRadius;
        float radialMask = 1.0 - smoothstep(0.35, 1.08, radialNorm);
        float verticalMask = 1.0 - smoothstep(0.55, 1.08, abs(delta.y) / halfH);

        inLightFactor = max(inLightFactor, radialMask * verticalMask);
      }
    } else {
      // Backwards-compatible ambient beam fallback when lightVolumes are omitted
      inLightFactor = 0.65;
    }

    float glintWave = 0.5 + 0.5 * sin(vGlintPhase);
    float microGlint = 0.78 + 0.22 * (glintWave * glintWave);

    float litVisibility = mix(0.55, 0.85, inLightFactor) * microGlint;
    float tyndallVisibility = mix(0.03, litVisibility, inLightFactor);

    float alpha = gaussian * vBoundsFade * vBokehFade * tyndallVisibility * uOpacity;
    if (alpha < 0.0015) {
      discard;
    }

    gl_FragColor = vec4(uColor, alpha);
  }
`;

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function DustMotes({
  count = 120,
  bounds = [4.4, 4.4, 4.0],
  position = [0, 2.7, 0],
  color = DEFAULT_DUST_COLOR,
  opacity = 0.55,
  lightVolumes,
  active = true,
  name = 'dust-motes',
}: DustMotesProps) {
  const isZoneActive = useZoneActive();
  const isActive = isZoneActive && active;
  const safeCount = Math.min(
    MAX_PARTICLE_COUNT,
    Math.max(MIN_PARTICLE_COUNT, Math.round(count))
  );
  const [bx, by, bz] = bounds;

  const geometry = useMemo(() => {
    const rand = createSeededRandom(202608);
    const positions = new Float32Array(safeCount * 3);
    const scales = new Float32Array(safeCount);
    const phases = new Float32Array(safeCount);
    const driftFreqs = new Float32Array(safeCount);

    for (let i = 0; i < safeCount; i++) {
      positions[i * 3] = (rand() - 0.5) * bx;
      positions[i * 3 + 1] = (rand() - 0.5) * by;
      positions[i * 3 + 2] = (rand() - 0.5) * bz;

      // Realistic distribution: mostly fine specks (0.4-0.9), occasional medium motes (1.0-1.6)
      const isMedium = rand() > 0.78;
      scales[i] = isMedium ? 1.0 + rand() * 0.6 : 0.4 + rand() * 0.5;
      phases[i] = rand() * Math.PI * 2;
      driftFreqs[i] = 0.18 + rand() * 0.34;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aDriftFreq', new THREE.BufferAttribute(driftFreqs, 1));
    return geo;
  }, [safeCount, bx, by, bz]);

  const materialRef = useRef<THREE.ShaderMaterial | null>(null);

  const uniforms = useMemo(() => {
    const activeVolumes = (lightVolumes ?? []).slice(0, MAX_LIGHT_VOLUMES);
    const posRadius: THREE.Vector4[] = [];
    const heights: number[] = [];

    for (let i = 0; i < MAX_LIGHT_VOLUMES; i++) {
      const vol = activeVolumes[i];
      if (vol) {
        posRadius.push(
          new THREE.Vector4(
            vol.center[0],
            vol.center[1],
            vol.center[2],
            vol.radius
          )
        );
        heights.push(vol.height);
      } else {
        posRadius.push(new THREE.Vector4(0, 0, 0, 0));
        heights.push(0);
      }
    }

    return {
      uTime: { value: 0 },
      uBounds: { value: new THREE.Vector3(bx, by, bz) },
      uPixelRatio: { value: 1 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uLightVolumeCount: { value: activeVolumes.length },
      uLightVolumePosRadius: { value: posRadius },
      uLightVolumeHeight: { value: heights },
    };
  }, [bx, by, bz, color, opacity, lightVolumes]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    const mat = materialRef.current;
    return () => {
      mat?.dispose();
    };
  }, []);

  useFrame((state) => {
    if (!isActive) return;
    if (materialRef.current) {
      materialRef.current.uniforms.uTime.value = state.clock.elapsedTime;
      materialRef.current.uniforms.uPixelRatio.value = Math.min(
        1.5,
        state.gl.getPixelRatio()
      );
    }
  });

  return (
    <points
      name={name}
      position={position}
      geometry={geometry}
      visible={isActive}
      raycast={NOOP_RAYCAST}
      renderOrder={5}
    >
      <shaderMaterial
        ref={materialRef}
        uniforms={uniforms}
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped
      />
    </points>
  );
}
