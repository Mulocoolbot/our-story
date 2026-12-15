'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useZoneActive } from '@/components/canvas/VisibilityZone';

export type LightShaftVariant = 'skylight' | 'spotlight';

export interface VolumetricLightShaftProps {
  variant: LightShaftVariant;
  position?: [number, number, number];
  rotation?: [number, number, number];
  topRadius?: number;
  bottomRadius?: number;
  height?: number;
  color?: string;
  opacity?: number;
}

const NOOP_RAYCAST = () => null;

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColor;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    float topSoft = smoothstep(1.0, 0.90, vUv.y);
    float verticalFalloff = pow(smoothstep(0.0, 0.92, vUv.y), 1.65);

    vec3 n = normalize(vWorldNormal);
    vec3 v = normalize(vViewDir);
    float ndotv = abs(dot(n, v));
    float fresnelFade = pow(clamp(ndotv, 0.0, 1.0), 1.85);

    float shimmer = 0.92 + 0.08 * sin(uTime * 0.45 + vUv.y * 5.0 + vUv.x * 6.28318);
    float alpha = topSoft * verticalFalloff * fresnelFade * uOpacity * shimmer;

    if (alpha < 0.002) {
      discard;
    }

    gl_FragColor = vec4(uColor, alpha);
  }
`;

export function VolumetricLightShaft({
  variant,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  topRadius,
  bottomRadius,
  height,
  color,
  opacity,
}: VolumetricLightShaftProps) {
  const isZoneActive = useZoneActive();
  const isSkylight = variant === 'skylight';
  const resolvedTopRadius = topRadius ?? (isSkylight ? 1.65 : 0.16);
  const resolvedBottomRadius = bottomRadius ?? (isSkylight ? 2.75 : 1.18);
  const resolvedHeight = height ?? (isSkylight ? 5.1 : 3.4);
  const resolvedColor = color ?? (isSkylight ? '#EED6AE' : '#F2DCB7');
  const resolvedOpacity = opacity ?? (isSkylight ? 0.13 : 0.095);
  const radialSegments = isSkylight ? 32 : 24;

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
      uColor: { value: new THREE.Color(resolvedColor) },
    }),
    [resolvedColor, resolvedOpacity]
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
    <mesh
      position={position}
      rotation={rotation}
      geometry={geometry}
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
