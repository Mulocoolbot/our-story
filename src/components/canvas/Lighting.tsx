'use client';

import { memo, useMemo } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { isSoftwareWebGLRenderer } from '@/lib/pbrTextureRegistry';
import { useMuseumStore } from '@/store/useMuseumStore';

const HUB_SKYLIGHT_LOCAL_Z = -0.5;

const StudioEnvironment = memo(function StudioEnvironment({
  resolution,
}: {
  resolution: number;
}) {
  return (
    <Environment
      resolution={resolution}
      frames={1}
      environmentIntensity={0.48}
    >
      <Lightformer
        form="rect"
        intensity={1.5}
        color="#F5E6CE"
        position={[0, 8, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[8, 8, 1]}
      />
      <Lightformer
        form="rect"
        intensity={0.55}
        color="#D4B586"
        position={[-10, 3.5, 2]}
        rotation={[0, Math.PI / 2, 0]}
        scale={[12, 3.5, 1]}
      />
      <Lightformer
        form="rect"
        intensity={0.55}
        color="#D4B586"
        position={[10, 3.5, 2]}
        rotation={[0, -Math.PI / 2, 0]}
        scale={[12, 3.5, 1]}
      />
      <Lightformer
        form="rect"
        intensity={0.08}
        color="#0C0B0A"
        position={[0, -4, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[18, 18, 1]}
      />
    </Environment>
  );
});

export interface LightingProps {
  isSoftwareRenderer?: boolean;
}

export function Lighting({
  isSoftwareRenderer = isSoftwareWebGLRenderer(),
}: LightingProps = {}) {
  const layout = useMuseumStore((state) => state.layout);

  const skylightTarget = useMemo(() => new THREE.Object3D(), []);
  const skylightX = layout.hub.origin[0];
  const skylightY = layout.hub.height - 0.08;
  const skylightZ = layout.hub.origin[2] + HUB_SKYLIGHT_LOCAL_Z;

  return (
    <>
      <color attach="background" args={['#0A0908']} />
      <fogExp2 attach="fog" args={['#0A0908', 0.024]} />

      <group name="gallery-lighting">
        <ambientLight intensity={0.07} color="#CFC4B4" />
        <hemisphereLight args={['#EEDCC2', '#0D0C0B', 0.11]} />

        <primitive
          object={skylightTarget}
          position={[skylightX, 0, skylightZ - 0.15]}
        />
        <spotLight
          position={[skylightX, skylightY, skylightZ]}
          target={skylightTarget}
          intensity={68}
          distance={20}
          decay={2}
          angle={0.98}
          penumbra={0.52}
          color="#F6E5C9"
          castShadow={!isSoftwareRenderer}
          shadow-mapSize={[1024, 1024]}
          shadow-camera-near={1}
          shadow-camera-far={20}
          shadow-bias={-0.0004}
          shadow-normalBias={0.025}
          shadow-radius={4}
        />

        <StudioEnvironment resolution={isSoftwareRenderer ? 64 : 256} />
      </group>
    </>
  );
}
