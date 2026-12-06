'use client';

import { Suspense } from 'react';
import { Environment } from '@react-three/drei';

export function Lighting() {
  return (
    <group name="gallery-lighting">
      <ambientLight intensity={0.45} color="#f7f4ee" />
      <hemisphereLight args={['#faf8f4', '#d8d2c7', 0.55]} />
      <directionalLight
        position={[4, 9, 6]}
        intensity={0.9}
        color="#fffaf0"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={35}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0004}
      />
      <Suspense fallback={null}>
        <Environment
          files="/textures/hdri/studio_small_08_1k.hdr"
          environmentIntensity={0.55}
        />
      </Suspense>
    </group>
  );
}
