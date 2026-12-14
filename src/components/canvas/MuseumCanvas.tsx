'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { AdaptiveDpr, Preload } from '@react-three/drei';
import {
  Bloom,
  EffectComposer,
  Noise,
  Vignette,
} from '@react-three/postprocessing';
import * as THREE from 'three';
import { MUSEUM_LAYOUT } from '@/lib/roomLayout';
import { useMuseumStore } from '@/store/useMuseumStore';
import { CameraRig } from './CameraRig';
import { Lighting } from './Lighting';
import { DynamicGalleryWing } from './rooms/DynamicGalleryWing';
import { LobbyHub } from './rooms/LobbyHub';
import { MuseumExterior } from './rooms/MuseumExterior';

function disposeSceneResources(scene: THREE.Scene) {
  scene.traverse((object) => {
    if (
      object instanceof THREE.Mesh ||
      object instanceof THREE.Points ||
      object instanceof THREE.Line
    ) {
      object.geometry?.dispose();
      const material = object.material;
      if (Array.isArray(material)) {
        for (const item of material) {
          item.dispose();
        }
      } else if (material) {
        material.dispose();
      }
    }
  });
}

export function MuseumCanvas() {
  const [contextLost, setContextLost] = useState(false);
  const cleanupRef = useRef<(() => void) | null>(null);
  const navigationMode = useMuseumStore((state) => state.navigationMode);
  const activeRoomId = useMuseumStore((state) => state.activeRoomId);
  const targetRoomId = useMuseumStore((state) => state.targetRoomId);
  const layout = useMuseumStore((state) => state.layout);
  const rooms = useMuseumStore((state) => state.rooms);

  const showExteriorAndHub = navigationMode !== 'room';

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const handleCreated = useCallback(
    ({
      gl,
      scene,
    }: {
      gl: THREE.WebGLRenderer;
      scene: THREE.Scene;
    }) => {
      const canvas = gl.domElement;

      const onLost = (event: Event) => {
        event.preventDefault();
        setContextLost(true);
      };

      const onRestored = () => {
        setContextLost(false);
      };

      canvas.addEventListener('webglcontextlost', onLost);
      canvas.addEventListener('webglcontextrestored', onRestored);

      cleanupRef.current = () => {
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
        disposeSceneResources(scene);
        gl.renderLists.dispose();
        gl.dispose();
      };
    },
    []
  );

  if (contextLost) {
    return (
      <div
        role="alert"
        className="fixed inset-0 z-10 flex flex-col items-center justify-center bg-[#11100F] px-6 text-center text-[#F4F2EE]"
      >
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-brass">
          WebGL Context Interrupted
        </p>
        <h2 className="mt-3 font-serif text-3xl tracking-tight">
          Koneksi grafis 3D terputus sementara
        </h2>
        <p className="mt-2 max-w-[46ch] text-sm leading-relaxed text-[#F4F2EE]/70">
          Muat ulang halaman untuk memulihkan sesi rendering galeri.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 min-h-[44px] border border-[#A68A64] px-6 py-2.5 font-mono text-xs uppercase tracking-[0.18em] text-[#F4F2EE] transition-all duration-150 hover:bg-[#A68A64] hover:text-[#11100F] active:scale-[0.98]"
        >
          Muat Ulang Galeri
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-0 h-screen w-screen touch-none bg-[#0E0D0C]">
      <Canvas
        shadows="percentage"
        dpr={[1, 1.5]}
        camera={{
          fov: 45,
          near: 0.1,
          far: 140,
          position: MUSEUM_LAYOUT.exterior.cameraStartPos,
        }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        onCreated={handleCreated}
      >
        <AdaptiveDpr pixelated />
        <Lighting />
        <CameraRig />

        <Suspense fallback={null}>
          <group visible={showExteriorAndHub}>
            <MuseumExterior exterior={layout.exterior} />
            <LobbyHub
              hub={layout.hub}
              wings={layout.wings}
              rooms={rooms}
            />
          </group>
          {layout.wings.map((room) => {
            const isWingVisible =
              navigationMode === 'room'
                ? room.id === activeRoomId
                : navigationMode === 'transitioning' &&
                  (room.id === targetRoomId || room.id === activeRoomId);
            return (
              <group key={room.id} visible={isWingVisible}>
                <DynamicGalleryWing
                  room={room}
                  wishlistPortal={layout.wishlistPortal}
                />
              </group>
            );
          })}
        </Suspense>

        <EffectComposer multisampling={0}>
          <Bloom
            mipmapBlur
            luminanceThreshold={0.88}
            intensity={0.42}
            radius={0.6}
          />
          <Vignette eskil={false} offset={0.22} darkness={0.62} />
          <Noise opacity={0.032} />
        </EffectComposer>

        <Preload all />
      </Canvas>
    </div>
  );
}
