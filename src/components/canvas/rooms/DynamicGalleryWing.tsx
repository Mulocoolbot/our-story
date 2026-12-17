'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Text, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { audioManager } from '@/lib/audioManager';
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
  ComputedWishlistPortal,
  ENTRY_ZONE_LENGTH,
} from '@/lib/roomLayout';
import { ExhibitFrame } from '@/components/canvas/rooms/ExhibitFrame';
import { useZoneActive } from '@/components/canvas/VisibilityZone';
import { VolumetricLightShaft } from '@/components/canvas/shaders/VolumetricLightShaft';
import { useMuseumStore } from '@/store/useMuseumStore';

export interface DynamicGalleryWingProps {
  room: ComputedRoom;
  nextCorridor?: ComputedCorridor;
  wishlistPortal?: ComputedWishlistPortal | null;
}

const NOOP_RAYCAST = () => null;

interface WishlistPortalGateProps {
  portal: ComputedWishlistPortal;
  onEnterWishlist: () => void;
  brassMaterial: ReturnType<typeof createMuseumMaterialSet>['mutedBrass'];
  brassHoverMaterial: ReturnType<
    typeof createMuseumMaterialSet
  >['mutedBrassHover'];
  recessMaterial: ReturnType<
    typeof createMuseumMaterialSet
  >['recessWallPlaster'];
  coveMaterial: ReturnType<typeof createMuseumMaterialSet>['coveEmissive'];
}

function WishlistPortalGate({
  portal,
  onEnterWishlist,
  brassMaterial,
  brassHoverMaterial,
  recessMaterial,
  coveMaterial,
}: WishlistPortalGateProps) {
  const isZoneActive = useZoneActive();
  const [hovered, setHovered] = useState(false);
  const activeHovered = isZoneActive && hovered;

  useEffect(() => {
    document.body.style.cursor = activeHovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [activeHovered]);

  const portalW = portal.width;
  const portalH = portal.height;
  const activeBrass = activeHovered ? brassHoverMaterial : brassMaterial;
  const interactiveRaycast = isZoneActive
    ? THREE.Mesh.prototype.raycast
    : NOOP_RAYCAST;

  return (
    <group
      name="wishlist-portal"
      position={portal.position}
      onClick={(e) => {
        if (!isZoneActive) return;
        e.stopPropagation();
        onEnterWishlist();
      }}
      onPointerOver={(e) => {
        if (!isZoneActive) return;
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh
        position={[0, portalH / 2, 0.02]}
        raycast={interactiveRaycast}
        material={recessMaterial}
      >
        <boxGeometry args={[portalW, portalH, 0.06]} />
      </mesh>

      {/* Brushed Brass Arch Frame */}
      <mesh
        position={[-portalW / 2, portalH / 2, 0.05]}
        raycast={interactiveRaycast}
        material={activeBrass}
      >
        <boxGeometry args={[0.09, portalH, 0.12]} />
      </mesh>
      <mesh
        position={[portalW / 2, portalH / 2, 0.05]}
        raycast={interactiveRaycast}
        material={activeBrass}
      >
        <boxGeometry args={[0.09, portalH, 0.12]} />
      </mesh>
      <mesh
        position={[0, portalH, 0.05]}
        raycast={interactiveRaycast}
        material={activeBrass}
      >
        <boxGeometry args={[portalW + 0.09, 0.09, 0.12]} />
      </mesh>

      {/* Warm Perimeter Threshold Cove Trim */}
      <mesh
        position={[0, portalH - 0.08, 0.04]}
        raycast={NOOP_RAYCAST}
        material={coveMaterial}
      >
        <boxGeometry args={[portalW - 0.16, 0.025, 0.02]} />
      </mesh>
      <mesh
        position={[0, 0.03, 0.05]}
        raycast={NOOP_RAYCAST}
        material={coveMaterial}
      >
        <boxGeometry args={[portalW - 0.12, 0.02, 0.06]} />
      </mesh>

      <Text
        raycast={NOOP_RAYCAST}
        font="/fonts/jetbrains-mono-latin-400.woff"
        position={[0, 1.98, 0.08]}
        fontSize={0.115}
        color="#F4F2EE"
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.12}
        maxWidth={portalW - 0.45}
        textAlign="center"
      >
        NEXT PAVILION — THE FUTURE WISHLIST
      </Text>

      <Text
        raycast={NOOP_RAYCAST}
        font="/fonts/jetbrains-mono-latin-400.woff"
        position={[0, 1.48, 0.08]}
        fontSize={0.062}
        color="#A68A64"
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.15}
      >
        ENTER CURATED ARCHIVE
      </Text>

      <VolumetricLightShaft
        variant="spotlight"
        position={[0, 2.35, 0.65]}
        rotation={[0.24, 0, 0]}
        topRadius={0.28}
        bottomRadius={1.65}
        height={3.6}
        opacity={hovered ? 0.13 : 0.085}
      />

      <pointLight
        position={[0, 3.6, 1.45]}
        intensity={isZoneActive ? (hovered ? 4.2 : 2.5) : 0}
        distance={8}
        decay={1.9}
        color={hovered ? '#FFE7C2' : '#F3D8AC'}
      />
    </group>
  );
}

export function DynamicGalleryWing({
  room,
  nextCorridor,
  wishlistPortal,
}: DynamicGalleryWingProps) {
  const isZoneActive = useZoneActive();
  const router = useRouter();
  const inspectedExhibitId = useMuseumStore(
    (state) => state.inspectedExhibitId
  );
  const setInspectedExhibitId = useMuseumStore(
    (state) => state.setInspectedExhibitId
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
  const repeatZ = Math.max(2, Math.round(depth / 4.5));

  const materials = useMemo(
    () =>
      createMuseumMaterialSet({
        mode: 'cc0-textures',
        floorRepeat: [3, repeatZ],
        wallRepeat: [repeatZ, 1],
        anisotropy: 4,
        textures: {
          floorMap: floorMaps.map,
          floorNormalMap: floorMaps.normalMap,
          floorRoughnessMap: floorMaps.roughnessMap,
          wallMap: wallMaps.map,
          wallNormalMap: wallMaps.normalMap,
          wallRoughnessMap: wallMaps.roughnessMap,
        },
      }),
    [floorMaps, wallMaps, repeatZ]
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

  const isFinalPortalRoom = Boolean(
    wishlistPortal && wishlistPortal.roomId === room.id
  );

  const handleSelectExhibit = (exhibitId: string) => {
    audioManager.playArtifactClick();
    setInspectedExhibitId(exhibitId);
  };

  const handleEnterWishlist = () => {
    audioManager.playArtifactClick();
    audioManager.pauseForRouteLeave();
    router.push('/wishlist');
  };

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
          <mesh material={materials.plaqueBacking}>
            <boxGeometry args={[2.3, 0.92, 0.04]} />
          </mesh>
          <mesh position={[0, 0.45, 0.015]} material={materials.mutedBrass}>
            <boxGeometry args={[2.32, 0.02, 0.015]} />
          </mesh>
          <mesh position={[0, -0.45, 0.015]} material={materials.mutedBrass}>
            <boxGeometry args={[2.32, 0.02, 0.015]} />
          </mesh>
          <Text
            raycast={NOOP_RAYCAST}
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

        {/* Exit Zone: Solid Back Wall (for Portal) OR Dividing Archway + Corridor */}
        {isFinalPortalRoom ? (
          <mesh
            position={[0, height / 2, -depth / 2]}
            receiveShadow
            material={materials.galleryWallPlaster}
          >
            <planeGeometry args={[width, height]} />
          </mesh>
        ) : nextCorridor ? (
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
        ) : null}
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

      {/* Final Wishlist Portal */}
      {isFinalPortalRoom && wishlistPortal && (
        <WishlistPortalGate
          portal={wishlistPortal}
          onEnterWishlist={handleEnterWishlist}
          brassMaterial={materials.mutedBrass}
          brassHoverMaterial={materials.mutedBrassHover}
          recessMaterial={materials.recessWallPlaster}
          coveMaterial={materials.coveEmissive}
        />
      )}
    </group>
  );
}
