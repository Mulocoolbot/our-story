'use client';

import {
  Fragment,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { AdaptiveDpr, PerformanceMonitor, Preload } from '@react-three/drei';
import {
  Bloom,
  EffectComposer,
  Noise,
  Vignette,
} from '@react-three/postprocessing';
import * as THREE from 'three';
import { preloadMuseumModels } from '@/lib/gltfLoaderConfig';
import { isSoftwareWebGLRenderer } from '@/lib/pbrTextureRegistry';
import { MUSEUM_LAYOUT } from '@/lib/roomLayout';
import type { AABB } from '@/lib/spatialCollision';
import { getCorridorZoneId } from '@/lib/visibilityCulling';
import { useMuseumStore } from '@/store/useMuseumStore';
import { CameraRig } from './CameraRig';
import { Lighting } from './Lighting';
import { VisibilityManager, VisibilityZone } from './VisibilityZone';
import { ConnectorCorridor } from './rooms/ConnectorCorridor';
import { DynamicGalleryWing } from './rooms/DynamicGalleryWing';
import { LobbyHub } from './rooms/LobbyHub';
import { MuseumExterior } from './rooms/MuseumExterior';

preloadMuseumModels();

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

function AdaptivePerformanceDriver() {
  const { setDpr, viewport } = useThree();
  const baseDpr = Math.min(1.5, Math.max(1, viewport.initialDpr));
  const loweredDpr = Math.max(0.6, Math.round(baseDpr * 0.65 * 100) / 100);
  const fallbackDpr = 0.6;

  return (
    <PerformanceMonitor
      ms={300}
      iterations={4}
      bounds={() => [20, 48]}
      flipflops={2}
      onDecline={() => setDpr(loweredDpr)}
      onIncline={() => setDpr(baseDpr)}
      onFallback={() => setDpr(fallbackDpr)}
    />
  );
}

export function MuseumCanvas() {
  const [contextLost, setContextLost] = useState(false);
  const [isSoftwareRenderer] = useState<boolean>(() =>
    isSoftwareWebGLRenderer()
  );
  const cleanupRef = useRef<(() => void) | null>(null);
  const layout = useMuseumStore((state) => state.layout);
  const rooms = useMuseumStore((state) => state.rooms);
  const isWishlistBookOpen = useMuseumStore(
    (state) => state.isWishlistBookOpen
  );

  const boundsByZoneId = useMemo(() => {
    const map = new Map<string, AABB>();
    for (const volume of layout.spatialBounds.walkableVolumes) {
      map.set(volume.zoneId, volume.bounds);
    }
    return map;
  }, [layout]);

  const exteriorBounds: AABB = boundsByZoneId.get('exterior') ?? {
    id: 'walkable-exterior',
    minX: -layout.exterior.width / 2,
    maxX: layout.exterior.width / 2,
    minY: -0.36,
    maxY: 12,
    minZ: layout.exterior.zEnd,
    maxZ: layout.exterior.zStart,
  };

  const hubBounds: AABB = boundsByZoneId.get('hub') ?? {
    id: 'walkable-hub',
    minX: -layout.hub.width / 2,
    maxX: layout.hub.width / 2,
    minY: 0,
    maxY: layout.hub.height,
    minZ: layout.hub.zEnd,
    maxZ: layout.hub.zStart,
  };

  useEffect(() => {
    preloadMuseumModels();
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
    <div className="museum-viewport-root fixed inset-0 z-0 w-screen touch-none overscroll-none bg-[#0E0D0C]">
      <Canvas
        className="touch-none overscroll-none"
        frameloop={isWishlistBookOpen ? 'never' : 'always'}
        shadows={isSoftwareRenderer ? false : 'percentage'}
        dpr={isSoftwareRenderer ? 0.5 : [1, 1.5]}
        camera={{
          fov: 45,
          near: 0.1,
          far: 140,
          position: MUSEUM_LAYOUT.exterior.cameraStartPos,
        }}
        gl={{
          antialias: !isSoftwareRenderer,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.1,
        }}
        onCreated={handleCreated}
      >
        {!isSoftwareRenderer && <AdaptiveDpr pixelated />}
        {!isSoftwareRenderer && <AdaptivePerformanceDriver />}
        <Lighting isSoftwareRenderer={isSoftwareRenderer} />
        <CameraRig />

        <VisibilityManager>
          <Suspense fallback={null}>
            <VisibilityZone
              zoneId="exterior"
              bounds={exteriorBounds}
              initialVisible
            >
              <MuseumExterior exterior={layout.exterior} />
            </VisibilityZone>
            <VisibilityZone zoneId="hub" bounds={hubBounds} initialVisible>
              <LobbyHub
                hub={layout.hub}
                wings={layout.wings}
                rooms={rooms}
              />
            </VisibilityZone>
            {layout.wings.map((room) => {
              const corridor = room.connectorCorridor;
              const corridorZoneId = getCorridorZoneId(room.id);
              const corridorBounds: AABB = boundsByZoneId.get(
                corridorZoneId
              ) ?? {
                id: `walkable-${corridorZoneId}`,
                minX: corridor.minX,
                maxX: corridor.maxX,
                minY: corridor.floorY,
                maxY: corridor.floorY + corridor.height,
                minZ: corridor.zNorth,
                maxZ: corridor.zSouth,
              };
              const roomBounds: AABB = boundsByZoneId.get(room.id) ?? {
                id: `walkable-${room.id}`,
                minX: room.centerX - room.width / 2,
                maxX: room.centerX + room.width / 2,
                minY: room.floorElevationY,
                maxY: room.floorElevationY + room.height,
                minZ: room.zEnd,
                maxZ: room.zStart,
              };
              return (
                <Fragment key={room.id}>
                  <VisibilityZone
                    zoneId={corridorZoneId}
                    bounds={corridorBounds}
                    initialVisible={false}
                  >
                    <ConnectorCorridor corridor={corridor} />
                  </VisibilityZone>
                  <VisibilityZone
                    zoneId={room.id}
                    bounds={roomBounds}
                    initialVisible={false}
                  >
                    <DynamicGalleryWing room={room} />
                  </VisibilityZone>
                </Fragment>
              );
            })}
          </Suspense>
        </VisibilityManager>

        {!isSoftwareRenderer && (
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
        )}

        {!isSoftwareRenderer && <Preload all />}
      </Canvas>
    </div>
  );
}
