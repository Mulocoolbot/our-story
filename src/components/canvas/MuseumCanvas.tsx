'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { AdaptiveDpr, Preload } from '@react-three/drei';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import { CameraRig } from './CameraRig';
import { Lighting } from './Lighting';
import { RoomEntryFoyer } from './rooms/RoomEntryFoyer';
import { RoomSampleGallery } from './rooms/RoomSampleGallery';

export function MuseumCanvas() {
  const [contextLost, setContextLost] = useState(false);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const handleCreated = useCallback(
    ({ gl }: { gl: { domElement: HTMLCanvasElement; dispose: () => void } }) => {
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
        gl.dispose();
      };
    },
    []
  );

  if (contextLost) {
    return (
      <div
        role="alert"
        className="fixed inset-0 z-10 flex flex-col items-center justify-center bg-gallery-stone px-6 text-center text-charcoal-ink"
      >
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-brass">
          WebGL Context Interrupted
        </p>
        <h2 className="mt-3 font-serif text-3xl tracking-tight">
          Koneksi grafis 3D terputus sementara
        </h2>
        <p className="mt-2 max-w-[46ch] text-sm leading-relaxed text-ink-muted">
          Muat ulang halaman untuk memulihkan sesi rendering galeri.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 min-h-[44px] border border-charcoal-ink px-6 py-2.5 font-mono text-xs uppercase tracking-[0.18em] transition-all duration-150 hover:bg-charcoal-ink hover:text-gallery-stone active:scale-[0.98]"
        >
          Muat Ulang Galeri
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-0 h-screen w-screen bg-gallery-stone">
      <Canvas
        shadows="percentage"
        dpr={[1, 1.5]}
        camera={{ fov: 45, near: 0.1, far: 100, position: [0, 1.68, 3.8] }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={handleCreated}
      >
        <color attach="background" args={['#F4F2EE']} />
        <fog attach="fog" args={['#F4F2EE', 13, 36]} />

        <AdaptiveDpr pixelated />
        <Lighting />
        <CameraRig />

        <Suspense fallback={null}>
          <RoomEntryFoyer />
          <RoomSampleGallery />
        </Suspense>

        <EffectComposer multisampling={0}>
          <Bloom
            mipmapBlur
            luminanceThreshold={1.15}
            luminanceSmoothing={0.25}
            intensity={0.35}
          />
          <Vignette eskil={false} offset={0.28} darkness={0.32} />
        </EffectComposer>

        <Preload all />
      </Canvas>
    </div>
  );
}
