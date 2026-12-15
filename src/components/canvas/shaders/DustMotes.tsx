'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useZoneActive } from '@/components/canvas/VisibilityZone';

export interface DustMotesProps {
  count?: number;
  bounds?: [number, number, number];
  position?: [number, number, number];
  color?: string;
  opacity?: number;
}

const NOOP_RAYCAST = () => null;

const VERTEX_SHADER = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  attribute float aSpeed;

  uniform float uTime;
  uniform vec3 uBounds;

  varying float vAlpha;

  void main() {
    vec3 pos = position;
    float t = uTime * aSpeed + aPhase;

    pos.x += sin(t * 0.7 + aPhase) * 0.18;
    pos.z += cos(t * 0.6 + aPhase * 1.3) * 0.18;
    pos.y = mod(pos.y + uBounds.y * 0.5 + uTime * aSpeed * 0.08, uBounds.y) - uBounds.y * 0.5;

    float edgeY = 1.0 - smoothstep(0.32, 0.50, abs(pos.y) / max(uBounds.y, 0.001));
    float edgeXZ = 1.0 - smoothstep(0.30, 0.52, length(pos.xz) / max(min(uBounds.x, uBounds.z), 0.001));
    float twinkle = 0.65 + 0.35 * sin(t * 1.4);

    vAlpha = edgeY * edgeXZ * twinkle;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aScale * (210.0 / max(-mvPosition.z, 0.5));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;

  varying float vAlpha;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5, 0.5));
    if (dist > 0.5) {
      discard;
    }

    float radial = smoothstep(0.5, 0.05, dist);
    float alpha = radial * radial * vAlpha * uOpacity;
    if (alpha < 0.003) {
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
  count = 150,
  bounds = [4.4, 4.4, 4.0],
  position = [0, 2.7, 0],
  color = '#F2DEC0',
  opacity = 0.38,
}: DustMotesProps) {
  const isZoneActive = useZoneActive();
  const safeCount = Math.min(180, Math.max(120, Math.round(count)));
  const [bx, by, bz] = bounds;

  const geometry = useMemo(() => {
    const rand = createSeededRandom(202607);
    const positions = new Float32Array(safeCount * 3);
    const scales = new Float32Array(safeCount);
    const phases = new Float32Array(safeCount);
    const speeds = new Float32Array(safeCount);

    for (let i = 0; i < safeCount; i++) {
      positions[i * 3] = (rand() - 0.5) * bx;
      positions[i * 3 + 1] = (rand() - 0.5) * by;
      positions[i * 3 + 2] = (rand() - 0.5) * bz;
      scales[i] = 0.65 + rand() * 1.15;
      phases[i] = rand() * Math.PI * 2;
      speeds[i] = 0.45 + rand() * 0.75;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    return geo;
  }, [safeCount, bx, by, bz]);

  const materialRef = useRef<THREE.ShaderMaterial | null>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uBounds: { value: new THREE.Vector3(bx, by, bz) },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    }),
    [bx, by, bz, color, opacity]
  );

  useEffect(() => {
    const mat = materialRef.current;
    return () => {
      geometry.dispose();
      mat?.dispose();
    };
  }, [geometry]);

  useFrame((state) => {
    if (!isZoneActive) return;
    if (materialRef.current) {
      materialRef.current.uniforms.uTime.value = state.clock.elapsedTime;
    }
  });

  return (
    <points
      position={position}
      geometry={geometry}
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
