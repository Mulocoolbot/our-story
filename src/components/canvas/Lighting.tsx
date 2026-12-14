'use client';

import { Suspense } from 'react';
import { Environment } from '@react-three/drei';
import { ROOM_HEIGHT } from '@/lib/roomLayout';
import { useMuseumStore } from '@/store/useMuseumStore';

export function Lighting() {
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
        <ambientLight intensity={0.18} color="#D8CFC2" />
        <hemisphereLight args={['#F4E6D0', '#181614', 0.25]} />

        {/* Primary skylight directional shadow caster for Room 00 */}
        <directionalLight
          position={[0.6, 8.8, -4.6]}
          intensity={1.35}
          color="#F6E5C9"
          castShadow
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

        {/* Lightweight non-shadow bay accent lights only for active/target wing */}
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
              intensity={3.2}
              distance={8.5}
              decay={2}
              color="#F3D9B2"
            />
          );
        })}

        <Suspense fallback={null}>
          <Environment
            files="/textures/hdri/studio_small_08_1k.hdr"
            environmentIntensity={0.22}
          />
        </Suspense>
      </group>
    </>
  );
}
