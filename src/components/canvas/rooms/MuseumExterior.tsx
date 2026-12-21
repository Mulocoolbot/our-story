'use client';

import { Suspense, useEffect, useMemo } from 'react';
import { Text, useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { RecessedFloorUplight } from '@/components/canvas/fixtures/LightFixtures';
import {
  GlbErrorBoundary,
  disposeClonedGlbScene,
  prepareClonedGlbScene,
} from '@/components/canvas/GlbModelBoundary';
import { useZoneActive } from '@/components/canvas/VisibilityZone';
import {
  DustMotes,
  type DustLightVolume,
} from '@/components/canvas/shaders/DustMotes';
import { VolumetricLightShaft } from '@/components/canvas/shaders/VolumetricLightShaft';
import {
  DRACO_DECODER_PATH,
  MUSEUM_EXTERIOR_GLB,
  configureGltfDecoder,
} from '@/lib/gltfLoaderConfig';
import {
  MUSEUM_CC0_TEXTURE_PATHS,
  MUSEUM_PALETTE,
  createMuseumMaterialSet,
} from '@/lib/museumMaterials';
import { ComputedExteriorLayout, MUSEUM_LAYOUT } from '@/lib/roomLayout';

configureGltfDecoder();

export interface MuseumExteriorProps {
  exterior?: ComputedExteriorLayout;
}

const NOOP_RAYCAST = () => null;

const FACADE_WIDTH = 22.0;
const FACADE_HEIGHT = 7.3;
const FACADE_THICKNESS = 0.7;
const PORTAL_WIDTH = 4.6;
const PORTAL_HEIGHT = 4.2;
const PILLAR_X_POSITIONS = [-6.8, -3.1, 3.1, 6.8] as const;

const ENTRANCE_STEPS = [
  { y: -0.3, zOffset: 2.4, width: 10.4, depth: 0.95 },
  { y: -0.18, zOffset: 1.55, width: 9.4, depth: 0.95 },
  { y: -0.06, zOffset: 0.65, width: 8.4, depth: 1.3 },
] as const;

function ExteriorGlbModel() {
  const { scene } = useGLTF(MUSEUM_EXTERIOR_GLB, DRACO_DECODER_PATH);
  const clonedScene = useMemo(
    () => prepareClonedGlbScene(scene, { castShadow: false }),
    [scene]
  );

  useEffect(() => {
    return () => {
      disposeClonedGlbScene(clonedScene);
    };
  }, [clonedScene]);

  return <primitive object={clonedScene} />;
}

function ProceduralExteriorFallback({
  resolved,
}: {
  resolved: ComputedExteriorLayout;
}) {
  const floorMaps = useTexture({
    map: MUSEUM_CC0_TEXTURE_PATHS.floor.map,
    normalMap: MUSEUM_CC0_TEXTURE_PATHS.floor.normalMap,
    roughnessMap: MUSEUM_CC0_TEXTURE_PATHS.floor.roughnessMap,
  });

  const wallMaps = useTexture({
    map: MUSEUM_CC0_TEXTURE_PATHS.wall.map,
    normalMap: MUSEUM_CC0_TEXTURE_PATHS.wall.normalMap,
    roughnessMap: MUSEUM_CC0_TEXTURE_PATHS.wall.roughnessMap,
  });

  const materials = useMemo(
    () =>
      createMuseumMaterialSet({
        mode: 'cc0-textures',
        floorRepeat: [6, 4],
        wallRepeat: [4, 2],
        anisotropy: 8,
        textures: {
          floorMap: floorMaps.map,
          floorNormalMap: floorMaps.normalMap,
          floorRoughnessMap: floorMaps.roughnessMap,
          wallMap: wallMaps.map,
          wallNormalMap: wallMaps.normalMap,
          wallRoughnessMap: wallMaps.roughnessMap,
        },
      }),
    [floorMaps, wallMaps]
  );

  useEffect(() => {
    return () => {
      materials.dispose();
    };
  }, [materials]);

  const facadeZ = resolved.facadeZ;
  const sideWingWidth = (FACADE_WIDTH - PORTAL_WIDTH) / 2;
  const sideWingCenterX = PORTAL_WIDTH / 2 + sideWingWidth / 2;
  const upperFriezeHeight = FACADE_HEIGHT - PORTAL_HEIGHT;

  return (
    <group name="museum-exterior-procedural-fallback">
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.36, resolved.zCenter + 1]}
        receiveShadow
        material={materials.floorTravertine}
      >
        <planeGeometry args={[resolved.width, resolved.length + 2]} />
      </mesh>

      {([-2.4, 2.4] as const).map((x) => (
        <mesh
          key={`plaza-inlay-${x}`}
          position={[x, -0.354, facadeZ + 8.0]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[0.04, 0.012, 10.0]} />
        </mesh>
      ))}

      {([-12.5, 12.5] as const).map((x) => (
        <group
          key={`plaza-curb-${x}`}
          position={[x, -0.135, facadeZ + 7.0]}
        >
          <mesh
            castShadow
            receiveShadow
            material={materials.architecturalTrim}
          >
            <boxGeometry args={[0.55, 0.45, 14.0]} />
          </mesh>
          <mesh position={[0, 0.23, 0]} material={materials.mutedBrass}>
            <boxGeometry args={[0.57, 0.018, 14.02]} />
          </mesh>
        </group>
      ))}

      {ENTRANCE_STEPS.map((step, idx) => (
        <group
          key={`entrance-step-${idx}`}
          position={[0, step.y, facadeZ + step.zOffset]}
        >
          <mesh
            castShadow
            receiveShadow
            material={materials.floorTravertine}
          >
            <boxGeometry args={[step.width, 0.12, step.depth]} />
          </mesh>
          <mesh
            position={[0, 0.056, step.depth / 2 - 0.01]}
            material={materials.mutedBrass}
          >
            <boxGeometry args={[step.width + 0.02, 0.014, 0.03]} />
          </mesh>
        </group>
      ))}

      <group position={[0, 0, facadeZ]}>
        {([-1, 1] as const).map((sign) => (
          <group
            key={`facade-wing-${sign}`}
            position={[sign * sideWingCenterX, 0, 0]}
          >
            <mesh
              position={[0, FACADE_HEIGHT / 2, 0]}
              castShadow
              receiveShadow
              material={materials.foyerWallPlaster}
            >
              <boxGeometry
                args={[sideWingWidth, FACADE_HEIGHT, FACADE_THICKNESS]}
              />
            </mesh>
            <mesh
              position={[sign * 0.4, 2.75, FACADE_THICKNESS / 2 - 0.04]}
              receiveShadow
              material={materials.recessWallPlaster}
            >
              <boxGeometry args={[sideWingWidth - 2.2, 4.2, 0.12]} />
            </mesh>
            <mesh
              position={[0, 4.2, FACADE_THICKNESS / 2 + 0.01]}
              material={materials.mutedBrass}
            >
              <boxGeometry args={[sideWingWidth - 0.4, 0.025, 0.02]} />
            </mesh>
            <mesh
              position={[0, 0.22, FACADE_THICKNESS / 2 + 0.01]}
              material={materials.mutedBrass}
            >
              <boxGeometry args={[sideWingWidth - 0.4, 0.02, 0.02]} />
            </mesh>
          </group>
        ))}

        <mesh
          position={[0, PORTAL_HEIGHT + upperFriezeHeight / 2, 0]}
          castShadow
          receiveShadow
          material={materials.foyerWallPlaster}
        >
          <boxGeometry
            args={[PORTAL_WIDTH, upperFriezeHeight, FACADE_THICKNESS]}
          />
        </mesh>

        <mesh
          position={[0, FACADE_HEIGHT + 0.12, 0.06]}
          castShadow
          material={materials.architecturalTrim}
        >
          <boxGeometry
            args={[FACADE_WIDTH + 0.5, 0.24, FACADE_THICKNESS + 0.24]}
          />
        </mesh>
        <mesh
          position={[0, FACADE_HEIGHT + 0.01, FACADE_THICKNESS / 2 + 0.19]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[FACADE_WIDTH + 0.52, 0.022, 0.02]} />
        </mesh>

        <mesh
          position={[-PORTAL_WIDTH / 2 + 0.02, PORTAL_HEIGHT / 2, 0]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[0.1, PORTAL_HEIGHT, FACADE_THICKNESS + 0.08]} />
        </mesh>
        <mesh
          position={[PORTAL_WIDTH / 2 - 0.02, PORTAL_HEIGHT / 2, 0]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[0.1, PORTAL_HEIGHT, FACADE_THICKNESS + 0.08]} />
        </mesh>
        <mesh
          position={[0, PORTAL_HEIGHT + 0.02, 0]}
          material={materials.mutedBrass}
        >
          <boxGeometry
            args={[PORTAL_WIDTH + 0.12, 0.1, FACADE_THICKNESS + 0.08]}
          />
        </mesh>

        {PILLAR_X_POSITIONS.map((px, idx) => (
          <group key={`facade-pillar-${idx}`} position={[px, 0, 0.68]}>
            <mesh
              position={[0, 0.14, 0]}
              castShadow
              receiveShadow
              material={materials.architecturalTrim}
            >
              <boxGeometry args={[0.78, 0.28, 0.78]} />
            </mesh>
            <mesh position={[0, 0.29, 0]} material={materials.mutedBrass}>
              <boxGeometry args={[0.74, 0.026, 0.74]} />
            </mesh>
            <mesh
              position={[0, 3.32, 0]}
              castShadow
              receiveShadow
              material={materials.foyerWallPlaster}
            >
              <boxGeometry args={[0.66, 6.1, 0.66]} />
            </mesh>
            <mesh position={[0, 6.38, 0]} material={materials.mutedBrass}>
              <boxGeometry args={[0.74, 0.026, 0.74]} />
            </mesh>
            <mesh
              position={[0, 6.53, 0]}
              castShadow
              material={materials.architecturalTrim}
            >
              <boxGeometry args={[0.8, 0.26, 0.8]} />
            </mesh>
            <group position={[0, 0.04, 0.4]}>
              <mesh material={materials.architecturalTrim}>
                <boxGeometry args={[0.42, 0.07, 0.16]} />
              </mesh>
              <mesh position={[0, 0.038, 0]} material={materials.coveEmissive}>
                <boxGeometry args={[0.34, 0.015, 0.09]} />
              </mesh>
            </group>
          </group>
        ))}

        <group position={[0, 6.72, 1.2]}>
          <mesh
            castShadow
            receiveShadow
            material={materials.architecturalTrim}
          >
            <boxGeometry args={[16.8, 0.26, 2.4]} />
          </mesh>
          <mesh position={[0, 0, 1.21]} material={materials.mutedBrass}>
            <boxGeometry args={[16.84, 0.07, 0.03]} />
          </mesh>
          <mesh position={[-8.41, 0, 0]} material={materials.mutedBrass}>
            <boxGeometry args={[0.03, 0.07, 2.42]} />
          </mesh>
          <mesh position={[8.41, 0, 0]} material={materials.mutedBrass}>
            <boxGeometry args={[0.03, 0.07, 2.42]} />
          </mesh>
          <mesh position={[0, -0.135, 0.45]} material={materials.coveEmissive}>
            <boxGeometry args={[14.4, 0.018, 0.08]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

export function MuseumExterior({ exterior }: MuseumExteriorProps) {
  const isZoneActive = useZoneActive();
  const resolved = exterior ?? MUSEUM_LAYOUT.exterior;
  const facadeZ = resolved.facadeZ;

  const dividerMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: MUSEUM_PALETTE.mutedBrass,
        roughness: 0.34,
        metalness: 0.78,
      }),
    []
  );

  const exteriorLightVolumes = useMemo<DustLightVolume[]>(
    () => [
      ...PILLAR_X_POSITIONS.map(
        (px): DustLightVolume => ({
          center: [px, 2.2, facadeZ + 1.08],
          radius: 0.72,
          height: 4.2,
        })
      ),
      {
        center: [0, 2.1, facadeZ + 0.65],
        radius: 2.3,
        height: 4.0,
      },
    ],
    [facadeZ]
  );

  useEffect(() => {
    return () => {
      dividerMaterial.dispose();
    };
  }, [dividerMaterial]);

  const fallback = <ProceduralExteriorFallback resolved={resolved} />;

  return (
    <group name="museum-exterior" visible={isZoneActive}>
      <GlbErrorBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <ExteriorGlbModel />
        </Suspense>
      </GlbErrorBoundary>

      <group position={[0, 0, facadeZ]}>
        <Text
          raycast={NOOP_RAYCAST}
          sdfGlyphSize={64}
          font="/fonts/instrument-serif-latin-400.woff"
          position={[0, 5.56, FACADE_THICKNESS / 2 + 0.03]}
          fontSize={0.78}
          color="#F4F2EE"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.12}
        >
          OUR STORY
        </Text>
        <mesh
          position={[0, 5.02, FACADE_THICKNESS / 2 + 0.02]}
          material={dividerMaterial}
        >
          <boxGeometry args={[3.4, 0.016, 0.015]} />
        </mesh>
        <Text
          raycast={NOOP_RAYCAST}
          sdfGlyphSize={64}
          font="/fonts/jetbrains-mono-latin-400.woff"
          position={[0, 4.74, FACADE_THICKNESS / 2 + 0.03]}
          fontSize={0.125}
          color="#A68A64"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.28}
        >
          ARCHITECTURAL MEMORY ARCHIVE
        </Text>

        {PILLAR_X_POSITIONS.map((px, idx) => (
          <group key={`facade-pillar-lighting-${idx}`}>
            <RecessedFloorUplight
              shape="square"
              position={[px, 0.078, 1.08]}
              active={isZoneActive}
              intensity={4.4}
              distance={7.5}
              color="#F3D6AE"
              name={`facade-uplight-${idx}`}
            />
            <VolumetricLightShaft
              variant="uplight"
              position={[px, 2.185, 1.08]}
              bottomRadius={0.14}
              topRadius={0.58}
              height={4.2}
              opacity={0.09}
              active={isZoneActive}
            />
          </group>
        ))}

        {/* Warm interior lobby spill leaking through grand entrance portal */}
        <pointLight
          position={[0, 2.8, -0.85]}
          intensity={isZoneActive ? 14 : 0}
          distance={12}
          decay={2}
          color="#EBC897"
        />

        <DustMotes
          count={110}
          bounds={[16.5, 5.2, 5.4]}
          position={[0, 2.5, 1.4]}
          opacity={0.48}
          lightVolumes={exteriorLightVolumes}
          name="exterior-dust-motes"
        />
      </group>
    </group>
  );
}
