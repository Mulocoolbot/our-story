'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useZoneActive } from '@/components/canvas/VisibilityZone';

export type WallWashVariant = 'scallop' | 'floor-pool';
export type FloorPoolShape = 'rect' | 'oval';

export interface GalleryWallWashProps {
  variant: WallWashVariant;
  position?: [number, number, number];
  rotation?: [number, number, number];
  size?: [number, number];
  shape?: FloorPoolShape;
  color?: string;
  outerColor?: string;
  opacity?: number;
  active?: boolean;
  name?: string;
}

const NOOP_RAYCAST = () => null;
const DEFAULT_CORE_COLOR = '#FFF2DC';
const DEFAULT_OUTER_COLOR = '#CFA063';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SCALLOP_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uCoreColor;
  uniform vec3 uOuterColor;
  uniform float uOpacity;

  varying vec2 vUv;

  void main() {
    if (uOpacity <= 0.0001) {
      discard;
    }

    float x = (vUv.x - 0.5) * 2.0;
    float t = clamp(1.0 - vUv.y, 0.0, 1.0);

    // Parabolic museum track-spotlight cutoff curve near the top of the frame
    float parabola = 0.07 + 0.52 * x * x;
    float topCutoff = smoothstep(parabola - 0.09, parabola + 0.14 + abs(x) * 0.12, t);

    float coneT = t > 0.0001 ? pow(t, 0.72) : 0.0;
    float halfWidth = mix(0.28, 0.92, coneT);
    float sideNorm = abs(x) / max(halfWidth, 0.001);
    float lateral = 1.0 - smoothstep(0.08, 1.0, sideNorm);
    lateral = lateral * lateral;

    float vBase = clamp(1.0 - t, 0.0, 1.0);
    float verticalDecay = vBase > 0.0001 ? pow(vBase, 1.55) : 0.0;

    float dy = (t - 0.24) / 0.28;
    float dx = x / 0.42;
    float hotCore = exp(-(dx * dx * 1.6 + dy * dy * 1.9));

    float edgeX = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
    float edgeY = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
    float edgeMask = edgeX * edgeY;

    float intensity = clamp(topCutoff * lateral * verticalDecay + hotCore * 0.48 * topCutoff, 0.0, 1.0);
    float alpha = intensity * edgeMask * uOpacity;

    if (alpha < 0.0015) {
      discard;
    }

    vec3 washColor = mix(uOuterColor, uCoreColor, clamp(intensity, 0.0, 1.0));
    gl_FragColor = vec4(washColor, alpha);
  }
`;

const FLOOR_POOL_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uCoreColor;
  uniform vec3 uOuterColor;
  uniform float uOpacity;
  uniform float uRoundness;

  varying vec2 vUv;

  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  void main() {
    if (uOpacity <= 0.0001) {
      discard;
    }

    vec2 p = (vUv - 0.5) * 2.0;
    float radius = mix(0.18, 0.46, uRoundness);
    float d = sdRoundedBox(p, vec2(0.46, 0.46), radius);

    float penumbra = 1.0 - smoothstep(-0.22, 0.48, d);
    float innerCore = 1.0 - smoothstep(-0.42, 0.18, d);

    float edgeX = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
    float edgeY = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
    float edgeMask = edgeX * edgeY;

    float intensity = clamp(penumbra * 0.72 + innerCore * 0.45, 0.0, 1.0);
    float alpha = intensity * edgeMask * uOpacity;

    if (alpha < 0.0015) {
      discard;
    }

    vec3 poolColor = mix(uOuterColor, uCoreColor, clamp(intensity, 0.0, 1.0));
    gl_FragColor = vec4(poolColor, alpha);
  }
`;

export function GalleryWallWash({
  variant,
  position = [0, 0, 0],
  rotation,
  size,
  shape = 'rect',
  color = DEFAULT_CORE_COLOR,
  outerColor = DEFAULT_OUTER_COLOR,
  opacity,
  active = true,
  name,
}: GalleryWallWashProps) {
  const isZoneActive = useZoneActive();
  const isActive = isZoneActive && active;
  const isFloorPool = variant === 'floor-pool';

  const resolvedRotation: [number, number, number] =
    rotation ?? (isFloorPool ? [-Math.PI / 2, 0, 0] : [0, 0, 0]);
  const [width, height] = size ?? (isFloorPool ? [5.6, 5.0] : [3.8, 4.4]);
  const resolvedOpacity = opacity ?? (isFloorPool ? 0.14 : 0.18);
  const effectiveOpacity = isActive ? resolvedOpacity : 0;
  const roundness = shape === 'oval' ? 1.0 : 0.0;

  const geometry = useMemo(
    () => new THREE.PlaneGeometry(width, height),
    [width, height]
  );

  const materialRef = useRef<THREE.ShaderMaterial | null>(null);

  const uniforms = useMemo(
    () => ({
      uCoreColor: { value: new THREE.Color(color) },
      uOuterColor: { value: new THREE.Color(outerColor) },
      uOpacity: { value: effectiveOpacity },
      uRoundness: { value: roundness },
    }),
    [color, outerColor, effectiveOpacity, roundness]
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

  return (
    <mesh
      name={name ?? `gallery-wall-wash-${variant}`}
      position={position}
      rotation={resolvedRotation}
      geometry={geometry}
      visible={isActive}
      castShadow={false}
      receiveShadow={false}
      raycast={NOOP_RAYCAST}
      renderOrder={3}
    >
      <shaderMaterial
        ref={materialRef}
        uniforms={uniforms}
        vertexShader={VERTEX_SHADER}
        fragmentShader={
          isFloorPool ? FLOOR_POOL_FRAGMENT_SHADER : SCALLOP_FRAGMENT_SHADER
        }
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
        side={THREE.DoubleSide}
        toneMapped
      />
    </mesh>
  );
}
