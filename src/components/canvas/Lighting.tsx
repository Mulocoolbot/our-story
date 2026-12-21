'use client';

import { memo } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import { isSoftwareWebGLRenderer } from '@/lib/pbrTextureRegistry';
import { ROOM_HEIGHT } from '@/lib/roomLayout';
import { useMuseumStore } from '@/store/useMuseumStore';

const StudioEnvironment = memo(function StudioEnvironment({
  resolution,
}: {
  resolution: number;
}) {
  return (
    <Environment
      resolution={resolution}
      frames={1}
      environmentIntensity={0.85}
    >
      <Lightformer
        form="rect"
        intensity={1.8}
        color="#F5E6CE"
        position={[0, 8, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[12, 12, 1]}
      />
      <Lightformer
        form="rect"
        intensity={0.75}
        color="#D6B98C"
        position={[-10, 3.5, 2]}
        rotation={[0, Math.PI / 2, 0]}
        scale={[14, 5, 1]}
      />
      <Lightformer
        form="rect"
        intensity={0.75}
        color="#D6B98C"
        position={[10, 3.5, 2]}
        rotation={[0, -Math.PI / 2, 0]}
        scale={[14, 5, 1]}
      />
      <Lightformer
        form="rect"
        intensity={0.2}
        color="#1E1B18"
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
  const activeRoomId = useMuseumStore((state) => state.activeRoomId);
  const targetRoomId = useMuseumStore((state) => state.targetRoomId);
  const layout = useMuseumStore((state) => state.layout);

  const visibleBayExhibits = layout.exhibits.filter(
    (exhibit) =>
      exhibit.roomId === activeRoomId || exhibit.roomId === targetRoomId
  );

  return (
    <>
      <color attach="background" args={['#0E0D0C']} />
      <fogExp2 attach="fog" args={['#0E0D0C', 0.022]} />

      <group name="gallery-lighting">
        <ambientLight intensity={0.22} color="#D8CFC2" />
        <hemisphereLight args={['#F4E6D0', '#1C1916', 0.32]} />

        <directionalLight
          position={[0.6, 8.8, -4.6]}
          intensity={1.45}
          color="#F6E5C9"
          castShadow={!isSoftwareRenderer}
          shadow-mapSize={[1024, 1024]}
          shadow-camera-near={1}
          shadow-camera-far={22}
          shadow-camera-left={-7}
          shadow-camera-right={7}
          shadow-camera-top={7}
          shadow-camera-bottom={-7}
          shadow-bias={-0.0004}
          shadow-normalBias={0.02}
        />

        {visibleBayExhibits.map((exhibit) => {
          const inwardSign = exhibit.side === 'left' ? 1 : -1;
          return (
            <pointLight
              key={`bay-accent-${exhibit.id}`}
              position={[
                exhibit.position[0] + inwardSign * 1.15,
                ROOM_HEIGHT - 0.55,
                exhibit.position[2],
              ]}
              intensity={3.4}
              distance={8.5}
              decay={2}
              color="#F3D9B2"
            />
          );
        })}

        <StudioEnvironment resolution={isSoftwareRenderer ? 64 : 256} />
      </group>
    </>
  );
}
