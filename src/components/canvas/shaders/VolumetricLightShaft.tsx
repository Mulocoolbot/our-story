'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useZoneActive } from '@/components/canvas/VisibilityZone';

export type LightShaftVariant = 'skylight' | 'uplight' | 'spotlight';

export interface VolumetricLightShaftProps {
  variant: LightShaftVariant;
  position?: [number, number, number];
  rotation?: [number, number, number];
  quaternion?: THREE.Quaternion;
  topRadius?: number;
  bottomRadius?: number;
  height?: number;
  color?: string;
  sourceColor?: string;
  farColor?: string;
  opacity?: number;
  active?: boolean;
}

interface ShaftPreset {
  topRadius: number;
  bottomRadius: number;
  height: number;
  opacity: number;
  radialSegments: number;
  invertAxial: number;
}

const SHAFT_PRESETS: Record<LightShaftVariant, ShaftPreset> = {
  skylight: {
    topRadius: 1.95,
    bottomRadius: 3.35,
    height: 5.5,
    opacity: 0.11,
    radialSegments: 32,
    invertAxial: 0.0,
  },
  uplight: {
    topRadius: 0.56,
    bottomRadius: 0.13,
    height: 3.8,
    opacity: 0.095,
    radialSegments: 24,
    invertAxial: 1.0,
  },
  spotlight: {
    topRadius: 0.065,
    bottomRadius: 1.08,
    height: 3.35,
    opacity: 0.095,
    radialSegments: 24,
    invertAxial: 0.0,
  },
};

const NOOP_RAYCAST = () => null;
const DEFAULT_SOURCE_COLOR = '#FFF2DC';
const DEFAULT_FAR_COLOR = '#CFA063';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uSourceColor;
  uniform vec3 uFarColor;
  uniform float uInvertAxial;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float tileValueNoise(vec2 p, float periodX) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);

    float x0 = mod(i.x, periodX);
    float x1 = mod(i.x + 1.0, periodX);

    float a = hash21(vec2(x0, i.y));
    float b = hash21(vec2(x1, i.y));
    float c = hash21(vec2(x0, i.y + 1.0));
    float d = hash21(vec2(x1, i.y + 1.0));

    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  void main() {
    // axialT = 0.0 at light source, 1.0 at far dissipated end
    float axialT = mix(1.0 - vUv.y, vUv.y, uInvertAxial);

    float ndotv = clamp(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0, 1.0);
    float fresnel = ndotv > 0.0001 ? pow(ndotv, 2.6) : 0.0;

    float sourceFade = smoothstep(0.0, 0.14, axialT);
    float farBase = clamp(1.0 - axialT, 0.0, 1.0);
    float farFade = farBase > 0.0001 ? pow(farBase, 1.85) : 0.0;

    float n1 = tileValueNoise(vec2(vUv.x * 4.0, axialT * 2.6 - uTime * 0.08), 4.0);
    float n2 = tileValueNoise(vec2(vUv.x * 8.0, axialT * 5.2 - uTime * 0.12 + 13.7), 8.0);
    float haze = 0.72 + 0.28 * (n1 * 0.68 + n2 * 0.32);

    vec3 beamColor = mix(uSourceColor, uFarColor, clamp(axialT, 0.0, 1.0));
    float alpha = sourceFade * farFade * fresnel * haze * uOpacity;

    if (alpha < 0.0015) {
      discard;
    }

    gl_FragColor = vec4(beamColor, alpha);
  }
`;

export function VolumetricLightShaft({
  variant,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  quaternion,
  topRadius,
  bottomRadius,
  height,
  color,
  sourceColor,
  farColor = DEFAULT_FAR_COLOR,
  opacity,
  active = true,
}: VolumetricLightShaftProps) {
  const isZoneActive = useZoneActive();
  const isActive = isZoneActive && active;
  const preset = SHAFT_PRESETS[variant];

  const resolvedTopRadius = topRadius ?? preset.topRadius;
  const resolvedBottomRadius = bottomRadius ?? preset.bottomRadius;
  const resolvedHeight = height ?? preset.height;
  const resolvedOpacity = opacity ?? preset.opacity;
  const resolvedSourceColor = sourceColor ?? color ?? DEFAULT_SOURCE_COLOR;
  const radialSegments = preset.radialSegments;
  const invertAxial = preset.invertAxial;

  const geometry = useMemo(
    () =>
      new THREE.CylinderGeometry(
        resolvedTopRadius,
        resolvedBottomRadius,
        resolvedHeight,
        radialSegments,
        1,
        true
      ),
    [resolvedTopRadius, resolvedBottomRadius, resolvedHeight, radialSegments]
  );

  const materialRef = useRef<THREE.ShaderMaterial | null>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: resolvedOpacity },
      uSourceColor: { value: new THREE.Color(resolvedSourceColor) },
      uFarColor: { value: new THREE.Color(farColor) },
      uInvertAxial: { value: invertAxial },
    }),
    [resolvedOpacity, resolvedSourceColor, farColor, invertAxial]
  );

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
    }
  });

  return (
    <mesh
      position={position}
      rotation={quaternion ? undefined : rotation}
      quaternion={quaternion}
      geometry={geometry}
      visible={isActive}
      castShadow={false}
      receiveShadow={false}
      raycast={NOOP_RAYCAST}
      renderOrder={4}
    >
      <shaderMaterial
        ref={materialRef}
        uniforms={uniforms}
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        side={THREE.DoubleSide}
        toneMapped
      />
    </mesh>
  );
}
