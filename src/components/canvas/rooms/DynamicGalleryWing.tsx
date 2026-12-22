'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { Text, useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { audioManager } from '@/lib/audioManager';
import {
  DRACO_DECODER_PATH,
  GALLERY_KIT_GLB,
  configureGltfDecoder,
  extractGalleryKitAssets,
} from '@/lib/gltfLoaderConfig';
import {
  MUSEUM_CC0_TEXTURE_PATHS,
  createMuseumMaterialSet,
} from '@/lib/museumMaterials';
import {
  BAY_SPACING,
  CORRIDOR_HEIGHT,
  CORRIDOR_WIDTH,
  ComputedCorridor,
  ComputedRoom,
  ENTRY_ZONE_LENGTH,
} from '@/lib/roomLayout';
import { GlbErrorBoundary } from '@/components/canvas/GlbModelBoundary';
import { ExhibitFrame } from '@/components/canvas/rooms/ExhibitFrame';
import {
  DustMotes,
  type DustLightVolume,
} from '@/components/canvas/shaders/DustMotes';
import { useZoneActive } from '@/components/canvas/VisibilityZone';
import { useMuseumStore } from '@/store/useMuseumStore';

configureGltfDecoder();

const KIT_PILLAR_HEIGHT = 5.4;

interface GalleryBayPillarsGlbProps {
  roomId: string;
  width: number;
  height: number;
  bayBoundaryZs: readonly number[];
}

function GalleryBayPillarsGlb({
  roomId,
  width,
  height,
  bayBoundaryZs,
}: GalleryBayPillarsGlbProps) {
  const { scene } = useGLTF(GALLERY_KIT_GLB, DRACO_DECODER_PATH);
  const kit = useMemo(() => extractGalleryKitAssets(scene), [scene]);
  const pillarScaleY = height / KIT_PILLAR_HEIGHT;

  return (
    <>
      {bayBoundaryZs.map((bz, idx) => (
        <group key={`pilaster-glb-${roomId}-${idx}`}>
          {([-1, 1] as const).map((sideSign) => (
            <group
              key={`pilaster-glb-${idx}-${sideSign}`}
              position={[sideSign * (width / 2 - 0.14), 0, bz]}
              scale={[1, pillarScaleY, 1]}
            >
              {kit.pillarParts.map((part) => (
                <mesh
                  key={part.name}
                  geometry={part.geometry}
                  material={part.material}
                  castShadow={part.castShadow}
                  receiveShadow={part.receiveShadow}
                />
              ))}
            </group>
          ))}
        </group>
      ))}
    </>
  );
}

interface GalleryPlaqueMountGlbProps {
  scale?: [number, number, number];
  active?: boolean;
  raycast?: THREE.Object3D['raycast'];
}

function GalleryPlaqueMountGlb({
  scale = [1, 1, 1],
  active = false,
  raycast,
}: GalleryPlaqueMountGlbProps) {
  const { scene } = useGLTF(GALLERY_KIT_GLB, DRACO_DECODER_PATH);
  const kit = useMemo(() => extractGalleryKitAssets(scene), [scene]);

  return (
    <group scale={scale}>
      {kit.plaqueMountParts.map((part) => (
        <mesh
          key={part.name}
          geometry={part.geometry}
          material={
            active && part.isBrass && kit.brassHoverMaterial
              ? kit.brassHoverMaterial
              : part.material
          }
          castShadow={part.castShadow}
          receiveShadow={part.receiveShadow}
          {...(raycast ? { raycast } : {})}
        />
      ))}
    </group>
  );
}

export interface DynamicGalleryWingProps {
  room: ComputedRoom;
  nextCorridor?: ComputedCorridor;
}

const NOOP_RAYCAST = () => null;

interface EndOfWingWallProps {
  width: number;
  height: number;
  depth: number;
  materials: ReturnType<typeof createMuseumMaterialSet>;
  onReturnToHub: () => void;
}

function EndOfWingWall({
  width,
  height,
  depth,
  materials,
  onReturnToHub,
}: EndOfWingWallProps) {
  const isZoneActive = useZoneActive();
  const [hovered, setHovered] = useState(false);
  const activeHovered = isZoneActive && hovered;

  useEffect(() => {
    document.body.style.cursor = activeHovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [activeHovered]);

  const interactiveRaycast = isZoneActive
    ? THREE.Mesh.prototype.raycast
    : NOOP_RAYCAST;
  const activeBrass = activeHovered
    ? materials.mutedBrassHover
    : materials.mutedBrass;

  const proceduralReturnPlaque = (
    <>
      <mesh
        raycast={interactiveRaycast}
        material={materials.plaqueBacking}
      >
        <boxGeometry args={[2.56, 0.78, 0.04]} />
      </mesh>
      <mesh
        position={[0, 0.39, 0.015]}
        raycast={interactiveRaycast}
        material={activeBrass}
      >
        <boxGeometry args={[2.6, 0.024, 0.03]} />
      </mesh>
      <mesh
        position={[0, -0.39, 0.015]}
        raycast={interactiveRaycast}
        material={activeBrass}
      >
        <boxGeometry args={[2.6, 0.024, 0.03]} />
      </mesh>
      <mesh
        position={[-1.29, 0, 0.015]}
        raycast={interactiveRaycast}
        material={activeBrass}
      >
        <boxGeometry args={[0.024, 0.804, 0.03]} />
      </mesh>
      <mesh
        position={[1.29, 0, 0.015]}
        raycast={interactiveRaycast}
        material={activeBrass}
      >
        <boxGeometry args={[0.024, 0.804, 0.03]} />
      </mesh>
    </>
  );

  return (
    <group name="end-of-wing-wall" position={[0, 0, -depth / 2]}>
      {/* Solid Warm Dark Plaster End Wall */}
      <mesh
        position={[0, height / 2, -0.18]}
        receiveShadow
        material={materials.galleryWallPlaster}
      >
        <boxGeometry args={[width + 0.36, height, 0.36]} />
      </mesh>

      {/* Baseboard & Crown Trim */}
      <mesh
        position={[0, 0.11, 0.03]}
        material={materials.architecturalTrim}
      >
        <boxGeometry args={[width, 0.22, 0.06]} />
      </mesh>
      <mesh
        position={[0, height - 0.12, 0.04]}
        material={materials.architecturalTrim}
      >
        <boxGeometry args={[width, 0.24, 0.08]} />
      </mesh>

      {/* Corner Pilasters */}
      {[-1, 1].map((sideSign) => (
        <group
          key={`end-corner-pilaster-${sideSign}`}
          position={[sideSign * (width / 2 - 0.2), 0, 0.2]}
        >
          <mesh
            position={[0, height / 2, 0]}
            castShadow
            receiveShadow
            material={materials.galleryWallPlaster}
          >
            <boxGeometry args={[0.4, height, 0.4]} />
          </mesh>
          <mesh
            position={[0, 0.11, 0]}
            material={materials.architecturalTrim}
          >
            <boxGeometry args={[0.44, 0.22, 0.44]} />
          </mesh>
          <mesh
            position={[0, height - 0.22, 0]}
            material={materials.mutedBrass}
          >
            <boxGeometry args={[0.42, 0.025, 0.42]} />
          </mesh>
        </group>
      ))}

      {/* Subtle Warm Floor & Upper Cove Light Strips */}
      <mesh
        position={[0, 0.03, 0.065]}
        raycast={NOOP_RAYCAST}
        material={materials.coveEmissive}
      >
        <boxGeometry args={[width - 0.9, 0.02, 0.015]} />
      </mesh>
      <mesh
        position={[0, height - 0.25, 0.04]}
        raycast={NOOP_RAYCAST}
        material={materials.coveEmissive}
      >
        <boxGeometry args={[width - 0.9, 0.02, 0.015]} />
      </mesh>

      {/* Subtle Recessed Feature Backing */}
      <mesh
        position={[0, 1.9, 0.02]}
        receiveShadow
        material={materials.recessWallPlaster}
      >
        <boxGeometry args={[3.4, 1.85, 0.04]} />
      </mesh>

      {/* Minimalist Diegetic Muted-Brass Framed Plaque */}
      <group
        name="end-of-wing-return-plaque"
        position={[0, 1.85, 0.06]}
        onClick={(e) => {
          if (!isZoneActive) return;
          e.stopPropagation();
          onReturnToHub();
        }}
        onPointerOver={(e) => {
          if (!isZoneActive) return;
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        <GlbErrorBoundary fallback={proceduralReturnPlaque}>
          <Suspense fallback={proceduralReturnPlaque}>
            <GalleryPlaqueMountGlb
              scale={[2.56 / 2.3, 0.78 / 0.92, 1]}
              active={activeHovered}
              raycast={interactiveRaycast}
            />
          </Suspense>
        </GlbErrorBoundary>

        <Text
          raycast={NOOP_RAYCAST}
          sdfGlyphSize={64}
          font="/fonts/jetbrains-mono-latin-400.woff"
          position={[0, 0, 0.028]}
          fontSize={0.088}
          color={activeHovered ? '#A68A64' : '#F4F2EE'}
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.14}
          maxWidth={2.3}
          textAlign="center"
        >
          END OF WING · RETURN TO HUB
        </Text>
      </group>

      <pointLight
        position={[0, height - 0.8, 1.35]}
        intensity={isZoneActive ? (activeHovered ? 2.4 : 1.6) : 0}
        distance={7}
        decay={2}
        color="#F3D8AC"
      />
    </group>
  );
}

export function DynamicGalleryWing({
  room,
  nextCorridor,
}: DynamicGalleryWingProps) {
  const isZoneActive = useZoneActive();
  const inspectedExhibitId = useMuseumStore(
    (state) => state.inspectedExhibitId
  );
  const setInspectedExhibitId = useMuseumStore(
    (state) => state.setInspectedExhibitId
  );
  const returnToHub = useMuseumStore((state) => state.returnToHub);
  const setHasInteractedAudio = useMuseumStore(
    (state) => state.setHasInteractedAudio
  );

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

  const [width, height, depth] = room.dimensions;
  const floorRepeatX = Math.max(2, Math.round(width / 2));
  const floorRepeatZ = Math.max(2, Math.round(depth / 2));
  const wallRepeatX = Math.max(2, Math.round(depth / 2));
  const wallRepeatY = Math.max(1, Math.round(height / 2));

  const materials = useMemo(
    () =>
      createMuseumMaterialSet({
        mode: 'cc0-textures',
        floorRepeat: [floorRepeatX, floorRepeatZ],
        wallRepeat: [wallRepeatX, wallRepeatY],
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
    [floorMaps, wallMaps, floorRepeatX, floorRepeatZ, wallRepeatX, wallRepeatY]
  );

  useEffect(() => {
    return () => {
      materials.dispose();
    };
  }, [materials]);

  const bayCount = Math.max(1, room.exhibits.length);
  const sideWallWidth = (width - CORRIDOR_WIDTH) / 2;

  const bayBoundaryZs = useMemo(
    () =>
      Array.from(
        { length: bayCount + 1 },
        (_, b) => depth / 2 - ENTRY_ZONE_LENGTH - b * BAY_SPACING
      ),
    [bayCount, depth]
  );

  const bayCenterZs = useMemo(
    () =>
      Array.from(
        { length: bayCount },
        (_, b) => depth / 2 - ENTRY_ZONE_LENGTH - (b + 0.5) * BAY_SPACING
      ),
    [bayCount, depth]
  );

  const wingLightVolumes = useMemo<DustLightVolume[]>(
    () =>
      room.exhibits.slice(0, 6).map((exhibit) => {
        const inwardSign = exhibit.side === 'left' ? 1 : -1;
        return {
          center: [
            exhibit.position[0] + inwardSign * 0.72,
            exhibit.position[1] + 1.35,
            exhibit.position[2],
          ],
          radius: 1.35,
          height: 3.6,
        };
      }),
    [room.exhibits]
  );

  const handleSelectExhibit = (exhibitId: string) => {
    audioManager.playArtifactClick();
    setInspectedExhibitId(exhibitId);
  };

  const handleReturnToHub = () => {
    audioManager.playArtifactClick();
    setHasInteractedAudio(true);
    returnToHub();
  };

  const proceduralEntryPlaque = (
    <>
      <mesh material={materials.plaqueBacking}>
        <boxGeometry args={[2.3, 0.92, 0.04]} />
      </mesh>
      <mesh position={[0, 0.45, 0.015]} material={materials.mutedBrass}>
        <boxGeometry args={[2.32, 0.02, 0.015]} />
      </mesh>
      <mesh position={[0, -0.45, 0.015]} material={materials.mutedBrass}>
        <boxGeometry args={[2.32, 0.02, 0.015]} />
      </mesh>
    </>
  );

  const proceduralBayPillars = (
    <>
      {bayBoundaryZs.map((bz, idx) => (
        <group key={`pilaster-${room.id}-${idx}`}>
          {[-1, 1].map((sideSign) => (
            <group
              key={`pilaster-${idx}-${sideSign}`}
              position={[sideSign * (width / 2 - 0.14), 0, bz]}
            >
              <mesh
                position={[0, height / 2, 0]}
                castShadow
                receiveShadow
                material={materials.galleryWallPlaster}
              >
                <boxGeometry args={[0.28, height, 0.42]} />
              </mesh>
              <mesh
                position={[0, 0.11, 0]}
                material={materials.architecturalTrim}
              >
                <boxGeometry args={[0.32, 0.22, 0.46]} />
              </mesh>
              <mesh
                position={[0, height - 0.22, 0]}
                material={materials.mutedBrass}
              >
                <boxGeometry args={[0.3, 0.025, 0.44]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </>
  );

  return (
    <group name={room.id}>
      <group position={room.origin}>
        {/* Dark Travertine Floor */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0, 0]}
          receiveShadow
          material={materials.floorTravertine}
        >
          <planeGeometry args={[width, depth]} />
        </mesh>

        {/* Ceiling */}
        <mesh
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, height, 0]}
          material={materials.galleryWallPlaster}
        >
          <planeGeometry args={[width, depth]} />
        </mesh>

        {/* West & East Outer Plaster Walls */}
        <mesh
          rotation={[0, Math.PI / 2, 0]}
          position={[-width / 2, height / 2, 0]}
          receiveShadow
          material={materials.galleryWallPlaster}
        >
          <planeGeometry args={[depth, height]} />
        </mesh>
        <mesh
          rotation={[0, -Math.PI / 2, 0]}
          position={[width / 2, height / 2, 0]}
          receiveShadow
          material={materials.galleryWallPlaster}
        >
          <planeGeometry args={[depth, height]} />
        </mesh>

        {/* Continuous Baseboards + Subtle Warm Floor Cove Strips */}
        <mesh
          position={[-width / 2 + 0.03, 0.11, 0]}
          material={materials.architecturalTrim}
        >
          <boxGeometry args={[0.06, 0.22, depth]} />
        </mesh>
        <mesh
          position={[width / 2 - 0.03, 0.11, 0]}
          material={materials.architecturalTrim}
        >
          <boxGeometry args={[0.06, 0.22, depth]} />
        </mesh>
        <mesh
          position={[-width / 2 + 0.065, 0.03, 0]}
          material={materials.coveEmissive}
        >
          <boxGeometry args={[0.015, 0.02, depth - 0.6]} />
        </mesh>
        <mesh
          position={[width / 2 - 0.065, 0.03, 0]}
          material={materials.coveEmissive}
        >
          <boxGeometry args={[0.015, 0.02, depth - 0.6]} />
        </mesh>

        {/* Front Entry Wall with Brass Archway Opening */}
        <group position={[0, 0, depth / 2]}>
          <mesh
            position={[
              -(CORRIDOR_WIDTH / 2 + sideWallWidth / 2),
              height / 2,
              0,
            ]}
            receiveShadow
            material={materials.galleryWallPlaster}
          >
            <boxGeometry args={[sideWallWidth, height, 0.36]} />
          </mesh>
          <mesh
            position={[
              CORRIDOR_WIDTH / 2 + sideWallWidth / 2,
              height / 2,
              0,
            ]}
            receiveShadow
            material={materials.galleryWallPlaster}
          >
            <boxGeometry args={[sideWallWidth, height, 0.36]} />
          </mesh>
          <mesh
            position={[
              0,
              CORRIDOR_HEIGHT + (height - CORRIDOR_HEIGHT) / 2,
              0,
            ]}
            receiveShadow
            material={materials.galleryWallPlaster}
          >
            <boxGeometry
              args={[CORRIDOR_WIDTH, height - CORRIDOR_HEIGHT, 0.36]}
            />
          </mesh>

          {/* Entry Arch Brass Trim */}
          <mesh
            position={[-CORRIDOR_WIDTH / 2, CORRIDOR_HEIGHT / 2, 0]}
            material={materials.mutedBrass}
          >
            <boxGeometry args={[0.07, CORRIDOR_HEIGHT, 0.42]} />
          </mesh>
          <mesh
            position={[CORRIDOR_WIDTH / 2, CORRIDOR_HEIGHT / 2, 0]}
            material={materials.mutedBrass}
          >
            <boxGeometry args={[0.07, CORRIDOR_HEIGHT, 0.42]} />
          </mesh>
          <mesh
            position={[0, CORRIDOR_HEIGHT, 0]}
            material={materials.mutedBrass}
          >
            <boxGeometry args={[CORRIDOR_WIDTH + 0.07, 0.07, 0.42]} />
          </mesh>
          <mesh position={[0, 0.006, 0]} material={materials.mutedBrass}>
            <boxGeometry args={[CORRIDOR_WIDTH - 0.06, 0.012, 0.42]} />
          </mesh>
          <mesh
            position={[0, CORRIDOR_HEIGHT - 0.07, 0.22]}
            material={materials.coveEmissive}
          >
            <boxGeometry args={[CORRIDOR_WIDTH - 0.16, 0.024, 0.02]} />
          </mesh>
        </group>

        {/* Entry Zone Location Identity Plaque */}
        <group
          position={[-width / 2 + 0.05, 2.05, depth / 2 - 2.1]}
          rotation={[0, Math.PI / 2, 0]}
        >
          <GlbErrorBoundary fallback={proceduralEntryPlaque}>
            <Suspense fallback={proceduralEntryPlaque}>
              <GalleryPlaqueMountGlb />
            </Suspense>
          </GlbErrorBoundary>
          <Text
            raycast={NOOP_RAYCAST}
            sdfGlyphSize={64}
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, 0.23, 0.026]}
            fontSize={0.056}
            color="#A68A64"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.18}
          >
            {room.config.code}
          </Text>
          <Text
            raycast={NOOP_RAYCAST}
            sdfGlyphSize={64}
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, 0.01, 0.026]}
            fontSize={0.105}
            color="#F4F2EE"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.08}
            maxWidth={2.0}
            textAlign="center"
          >
            {room.config.title}
          </Text>
          <Text
            raycast={NOOP_RAYCAST}
            sdfGlyphSize={64}
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, -0.24, 0.026]}
            fontSize={0.048}
            color="#8F877B"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.14}
            maxWidth={2.0}
            textAlign="center"
          >
            {room.config.locationTag}
          </Text>
        </group>

        {/* Modular Symmetrical Wall Pilasters at Bay Boundaries */}
        <GlbErrorBoundary fallback={proceduralBayPillars}>
          <Suspense fallback={proceduralBayPillars}>
            <GalleryBayPillarsGlb
              roomId={room.id}
              width={width}
              height={height}
              bayBoundaryZs={bayBoundaryZs}
            />
          </Suspense>
        </GlbErrorBoundary>

        {/* Modular Recessed Ceiling Coffers & Warm Overhead Ambient Fill per Bay */}
        {bayCenterZs.map((cz, idx) => (
          <group key={`coffer-${room.id}-${idx}`} position={[0, height, cz]}>
            <mesh
              position={[0, -0.06, 0]}
              material={materials.architecturalTrim}
            >
              <boxGeometry args={[3.4, 0.12, BAY_SPACING - 1.2]} />
            </mesh>
            <mesh
              position={[0, -0.11, 0]}
              material={materials.coveEmissive}
            >
              <boxGeometry args={[2.2, 0.025, BAY_SPACING - 2.0]} />
            </mesh>
          </group>
        ))}

        {/* Recessed Wall Bays behind Each Exhibit */}
        {room.exhibits.map((exhibit) => {
          const localZ = exhibit.position[2] - room.origin[2];
          const sideSign = exhibit.side === 'left' ? -1 : 1;
          const alcoveW = Math.max(2.6, exhibit.dimensions.width + 1.15);
          const alcoveH = Math.max(2.9, exhibit.dimensions.height + 1.0);

          return (
            <group
              key={`alcove-${exhibit.id}`}
              position={[sideSign * (width / 2 - 0.03), 1.95, localZ]}
              rotation={[0, exhibit.rotationY, 0]}
            >
              <mesh material={materials.recessWallPlaster}>
                <boxGeometry args={[alcoveW, alcoveH, 0.06]} />
              </mesh>
              <mesh
                position={[0, alcoveH / 2 + 0.015, 0.015]}
                material={materials.mutedBrass}
              >
                <boxGeometry args={[alcoveW + 0.04, 0.02, 0.04]} />
              </mesh>
              <mesh
                position={[0, -alcoveH / 2 - 0.015, 0.015]}
                material={materials.mutedBrass}
              >
                <boxGeometry args={[alcoveW + 0.04, 0.02, 0.04]} />
              </mesh>
            </group>
          );
        })}

        {/* Exit Zone: Dividing Archway + Corridor OR Sealed Architectural End Wall */}
        {nextCorridor ? (
          <group position={[0, 0, -depth / 2]}>
            <mesh
              position={[
                -(CORRIDOR_WIDTH / 2 + sideWallWidth / 2),
                height / 2,
                0,
              ]}
              receiveShadow
              material={materials.galleryWallPlaster}
            >
              <boxGeometry args={[sideWallWidth, height, 0.36]} />
            </mesh>
            <mesh
              position={[
                CORRIDOR_WIDTH / 2 + sideWallWidth / 2,
                height / 2,
                0,
              ]}
              receiveShadow
              material={materials.galleryWallPlaster}
            >
              <boxGeometry args={[sideWallWidth, height, 0.36]} />
            </mesh>
            <mesh
              position={[
                0,
                CORRIDOR_HEIGHT + (height - CORRIDOR_HEIGHT) / 2,
                0,
              ]}
              receiveShadow
              material={materials.galleryWallPlaster}
            >
              <boxGeometry
                args={[CORRIDOR_WIDTH, height - CORRIDOR_HEIGHT, 0.36]}
              />
            </mesh>
            <mesh
              position={[-CORRIDOR_WIDTH / 2, CORRIDOR_HEIGHT / 2, 0]}
              material={materials.mutedBrass}
            >
              <boxGeometry args={[0.07, CORRIDOR_HEIGHT, 0.42]} />
            </mesh>
            <mesh
              position={[CORRIDOR_WIDTH / 2, CORRIDOR_HEIGHT / 2, 0]}
              material={materials.mutedBrass}
            >
              <boxGeometry args={[0.07, CORRIDOR_HEIGHT, 0.42]} />
            </mesh>
            <mesh
              position={[0, CORRIDOR_HEIGHT, 0]}
              material={materials.mutedBrass}
            >
              <boxGeometry args={[CORRIDOR_WIDTH + 0.07, 0.07, 0.42]} />
            </mesh>

            {/* Connecting Corridor to Next Gallery Wing */}
            <group position={[0, 0, -nextCorridor.length / 2]}>
              <mesh
                rotation={[-Math.PI / 2, 0, 0]}
                position={[0, 0, 0]}
                receiveShadow
                material={materials.floorTravertine}
              >
                <planeGeometry
                  args={[nextCorridor.width, nextCorridor.length]}
                />
              </mesh>
              <mesh
                rotation={[Math.PI / 2, 0, 0]}
                position={[0, nextCorridor.height, 0]}
                material={materials.architecturalTrim}
              >
                <planeGeometry
                  args={[nextCorridor.width, nextCorridor.length]}
                />
              </mesh>
              <mesh
                rotation={[0, Math.PI / 2, 0]}
                position={[-nextCorridor.width / 2, nextCorridor.height / 2, 0]}
                receiveShadow
                material={materials.galleryWallPlaster}
              >
                <planeGeometry
                  args={[nextCorridor.length, nextCorridor.height]}
                />
              </mesh>
              <mesh
                rotation={[0, -Math.PI / 2, 0]}
                position={[nextCorridor.width / 2, nextCorridor.height / 2, 0]}
                receiveShadow
                material={materials.galleryWallPlaster}
              >
                <planeGeometry
                  args={[nextCorridor.length, nextCorridor.height]}
                />
              </mesh>
              <mesh
                position={[-nextCorridor.width / 2 + 0.03, 0.04, 0]}
                material={materials.coveEmissive}
              >
                <boxGeometry args={[0.04, 0.03, nextCorridor.length - 0.1]} />
              </mesh>
              <mesh
                position={[nextCorridor.width / 2 - 0.03, 0.04, 0]}
                material={materials.coveEmissive}
              >
                <boxGeometry args={[0.04, 0.03, nextCorridor.length - 0.1]} />
              </mesh>
              <pointLight
                position={[0, nextCorridor.height - 0.4, 0]}
                intensity={isZoneActive ? 1.5 : 0}
                distance={8}
                decay={2}
                color="#EED2A5"
              />
            </group>
          </group>
        ) : (
          <EndOfWingWall
            width={width}
            height={height}
            depth={depth}
            materials={materials}
            onReturnToHub={handleReturnToHub}
          />
        )}
        <DustMotes
          count={110}
          bounds={[
            Math.max(4, width - 1.0),
            Math.max(2.5, height - 0.8),
            Math.max(8, depth - 2.0),
          ]}
          position={[0, height / 2, 0]}
          opacity={0.48}
          lightVolumes={wingLightVolumes}
          name={`wing-dust-${room.id}`}
        />
      </group>

      {/* Exhibit Frames placed at World Coordinates from roomLayout */}
      {room.exhibits.map((exhibit) => (
        <ExhibitFrame
          key={exhibit.id}
          exhibit={exhibit.item}
          layout={exhibit}
          isInspected={inspectedExhibitId === exhibit.id}
          onSelect={handleSelectExhibit}
          brassMaterial={materials.mutedBrass}
          brassHoverMaterial={materials.mutedBrassHover}
          matBoardMaterial={materials.matBoard}
        />
      ))}
    </group>
  );
}
