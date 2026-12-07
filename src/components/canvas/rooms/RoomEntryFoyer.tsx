'use client';

import { useEffect, useMemo } from 'react';
import { Text, useTexture } from '@react-three/drei';
import {
  MUSEUM_CC0_TEXTURE_PATHS,
  createMuseumMaterialSet,
} from '@/lib/museumMaterials';
import {
  CORRIDOR_HEIGHT,
  CORRIDOR_LENGTH,
  CORRIDOR_WIDTH,
  ComputedCorridor,
  ComputedRoom,
  getComputedRoomById,
} from '@/lib/roomLayout';
import { DustMotes } from '@/components/canvas/shaders/DustMotes';
import { VolumetricLightShaft } from '@/components/canvas/shaders/VolumetricLightShaft';

export interface RoomEntryFoyerProps {
  room?: ComputedRoom;
  nextCorridor?: ComputedCorridor;
}

const NOOP_RAYCAST = () => null;

export function RoomEntryFoyer({ room, nextCorridor }: RoomEntryFoyerProps) {
  const resolvedRoom = room ?? getComputedRoomById('room-00-foyer');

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
        floorRepeat: [3, 3],
        wallRepeat: [2, 1],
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
    [floorMaps, wallMaps]
  );

  useEffect(() => {
    return () => {
      materials.dispose();
    };
  }, [materials]);

  if (!resolvedRoom) return null;

  const [width, height, depth] = resolvedRoom.dimensions;
  const portalWidth = CORRIDOR_WIDTH;
  const portalHeight = CORRIDOR_HEIGHT;
  const sideWallWidth = (width - portalWidth) / 2;

  const skylightW = 4.2;
  const skylightD = 3.8;
  const sideCeilingW = (width - skylightW) / 2;
  const endCeilingD = (depth - skylightD) / 2;

  const pillarX = width / 2 - 0.55;
  const pillarZ = depth / 2 - 1.65;
  const pillarPositions: [number, number][] = [
    [-pillarX, pillarZ],
    [pillarX, pillarZ],
    [-pillarX, -pillarZ],
    [pillarX, -pillarZ],
  ];

  const corridorLength = nextCorridor?.length ?? CORRIDOR_LENGTH;
  const corridorW = nextCorridor?.width ?? CORRIDOR_WIDTH;
  const corridorH = nextCorridor?.height ?? CORRIDOR_HEIGHT;

  return (
    <group name={resolvedRoom.id} position={resolvedRoom.origin}>
      {/* Dark Travertine Floor */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        receiveShadow
        material={materials.floorTravertine}
      >
        <planeGeometry args={[width, depth]} />
      </mesh>

      {/* Subtle Floor Brass Inlay framing the Skylight Pool */}
      <mesh
        position={[0, 0.004, skylightD / 2]}
        material={materials.mutedBrass}
      >
        <boxGeometry args={[skylightW + 0.6, 0.008, 0.025]} />
      </mesh>
      <mesh
        position={[0, 0.004, -skylightD / 2]}
        material={materials.mutedBrass}
      >
        <boxGeometry args={[skylightW + 0.6, 0.008, 0.025]} />
      </mesh>

      {/* Recessed Coffered Ceiling around Central Skylight Opening */}
      <mesh
        position={[0, height, skylightD / 2 + endCeilingD / 2]}
        rotation={[Math.PI / 2, 0, 0]}
        material={materials.foyerWallPlaster}
      >
        <planeGeometry args={[width, endCeilingD]} />
      </mesh>
      <mesh
        position={[0, height, -(skylightD / 2 + endCeilingD / 2)]}
        rotation={[Math.PI / 2, 0, 0]}
        material={materials.foyerWallPlaster}
      >
        <planeGeometry args={[width, endCeilingD]} />
      </mesh>
      <mesh
        position={[-(skylightW / 2 + sideCeilingW / 2), height, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        material={materials.foyerWallPlaster}
      >
        <planeGeometry args={[sideCeilingW, skylightD]} />
      </mesh>
      <mesh
        position={[skylightW / 2 + sideCeilingW / 2, height, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        material={materials.foyerWallPlaster}
      >
        <planeGeometry args={[sideCeilingW, skylightD]} />
      </mesh>

      {/* Recessed Skylight Well, Brass Coffer Trim, Diffuser & Warm Cove */}
      <group position={[0, height + 0.14, 0]}>
        <mesh position={[0, 0.14, 0]} material={materials.skylightDiffuser}>
          <boxGeometry args={[skylightW - 0.16, 0.06, skylightD - 0.16]} />
        </mesh>
        <mesh
          position={[0, -0.1, skylightD / 2]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[skylightW + 0.14, 0.28, 0.08]} />
        </mesh>
        <mesh
          position={[0, -0.1, -skylightD / 2]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[skylightW + 0.14, 0.28, 0.08]} />
        </mesh>
        <mesh
          position={[-skylightW / 2, -0.1, 0]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[0.08, 0.28, skylightD]} />
        </mesh>
        <mesh
          position={[skylightW / 2, -0.1, 0]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[0.08, 0.28, skylightD]} />
        </mesh>
      </group>

      {/* Volumetric Skylight Beam & Floating Dust Motes */}
      <VolumetricLightShaft
        variant="skylight"
        position={[0, height / 2 + 0.12, 0]}
        topRadius={1.7}
        bottomRadius={2.85}
        height={height - 0.1}
        opacity={0.135}
      />
      <DustMotes
        count={150}
        bounds={[4.2, height - 0.9, 3.8]}
        position={[0, height * 0.5, 0]}
        opacity={0.36}
      />

      {/* Focused Overhead Skylight Fill */}
      <pointLight
        position={[0, height - 0.35, 0]}
        intensity={3.6}
        distance={13}
        decay={1.85}
        color="#F6E5C9"
      />

      {/* Side Walls + Baseboards + Recessed Plaster Panel Reveals */}
      <mesh
        rotation={[0, Math.PI / 2, 0]}
        position={[-width / 2, height / 2, 0]}
        receiveShadow
        material={materials.foyerWallPlaster}
      >
        <planeGeometry args={[depth, height]} />
      </mesh>
      <mesh
        rotation={[0, -Math.PI / 2, 0]}
        position={[width / 2, height / 2, 0]}
        receiveShadow
        material={materials.foyerWallPlaster}
      >
        <planeGeometry args={[depth, height]} />
      </mesh>
      <mesh
        position={[0, height / 2, depth / 2]}
        material={materials.foyerWallPlaster}
      >
        <planeGeometry args={[width, height]} />
      </mesh>

      {/* Side Wall Baseboards */}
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

      {/* Recessed Wall Panel Reveals on West and East Walls */}
      {[-1, 1].map((sideSign) => (
        <group
          key={`foyer-panel-${sideSign}`}
          position={[sideSign * (width / 2 - 0.03), height * 0.52, 0]}
        >
          <mesh material={materials.recessWallPlaster}>
            <boxGeometry args={[0.04, 3.2, 4.6]} />
          </mesh>
          <mesh position={[0, -1.61, 0]} material={materials.mutedBrass}>
            <boxGeometry args={[0.05, 0.02, 4.64]} />
          </mesh>
        </group>
      ))}

      {/* 4 Symmetrical Architectural Pillars with Baseboard & Brass Collars */}
      {pillarPositions.map(([px, pz], idx) => (
        <group key={`foyer-pillar-${idx}`} position={[px, 0, pz]}>
          <mesh
            position={[0, 0.12, 0]}
            castShadow
            receiveShadow
            material={materials.architecturalTrim}
          >
            <boxGeometry args={[0.56, 0.24, 0.56]} />
          </mesh>
          <mesh position={[0, 0.25, 0]} material={materials.mutedBrass}>
            <boxGeometry args={[0.52, 0.025, 0.52]} />
          </mesh>
          <mesh
            position={[0, height / 2, 0]}
            castShadow
            receiveShadow
            material={materials.foyerWallPlaster}
          >
            <boxGeometry args={[0.46, height - 0.48, 0.46]} />
          </mesh>
          <mesh position={[0, height - 0.24, 0]} material={materials.mutedBrass}>
            <boxGeometry args={[0.52, 0.025, 0.52]} />
          </mesh>
          <mesh
            position={[0, height - 0.11, 0]}
            material={materials.architecturalTrim}
          >
            <boxGeometry args={[0.58, 0.22, 0.58]} />
          </mesh>
        </group>
      ))}

      {/* Dividing Portal Wall with Brass Threshold Archway */}
      <group position={[0, 0, -depth / 2]}>
        <mesh
          position={[-(portalWidth / 2 + sideWallWidth / 2), height / 2, 0]}
          receiveShadow
          castShadow
          material={materials.foyerWallPlaster}
        >
          <boxGeometry args={[sideWallWidth, height, 0.44]} />
        </mesh>
        <mesh
          position={[portalWidth / 2 + sideWallWidth / 2, height / 2, 0]}
          receiveShadow
          castShadow
          material={materials.foyerWallPlaster}
        >
          <boxGeometry args={[sideWallWidth, height, 0.44]} />
        </mesh>
        <mesh
          position={[0, portalHeight + (height - portalHeight) / 2, 0]}
          receiveShadow
          castShadow
          material={materials.foyerWallPlaster}
        >
          <boxGeometry args={[portalWidth, height - portalHeight, 0.44]} />
        </mesh>

        {/* Brushed Muted Brass Threshold Frame */}
        <mesh
          position={[-portalWidth / 2, portalHeight / 2, 0]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[0.08, portalHeight, 0.5]} />
        </mesh>
        <mesh
          position={[portalWidth / 2, portalHeight / 2, 0]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[0.08, portalHeight, 0.5]} />
        </mesh>
        <mesh
          position={[0, portalHeight, 0]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[portalWidth + 0.08, 0.08, 0.5]} />
        </mesh>

        {/* Editorial Architectural Wall Plaque */}
        <group position={[0, 4.45, 0.24]}>
          <mesh material={materials.plaqueBacking}>
            <boxGeometry args={[3.7, 0.72, 0.04]} />
          </mesh>
          <mesh position={[0, 0.35, 0.018]} material={materials.mutedBrass}>
            <boxGeometry args={[3.72, 0.02, 0.015]} />
          </mesh>
          <mesh position={[0, -0.35, 0.018]} material={materials.mutedBrass}>
            <boxGeometry args={[3.72, 0.02, 0.015]} />
          </mesh>
          <Text
            raycast={NOOP_RAYCAST}
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, 0.1, 0.026]}
            fontSize={0.14}
            color="#F4F2EE"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.14}
          >
            OUR STORY — ARCHIVE 00
          </Text>
          <Text
            raycast={NOOP_RAYCAST}
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, -0.13, 0.026]}
            fontSize={0.072}
            color="#A68A64"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.15}
          >
            CURATED SPATIAL EXHIBITION
          </Text>
        </group>

        {/* Transition Corridor to Room 01 with Warm Floor Cove Lights */}
        <group position={[0, 0, -corridorLength / 2]}>
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0, 0]}
            receiveShadow
            material={materials.floorTravertine}
          >
            <planeGeometry args={[corridorW, corridorLength]} />
          </mesh>
          <mesh
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, corridorH, 0]}
            material={materials.architecturalTrim}
          >
            <planeGeometry args={[corridorW, corridorLength]} />
          </mesh>
          <mesh
            rotation={[0, Math.PI / 2, 0]}
            position={[-corridorW / 2, corridorH / 2, 0]}
            receiveShadow
            material={materials.foyerWallPlaster}
          >
            <planeGeometry args={[corridorLength, corridorH]} />
          </mesh>
          <mesh
            rotation={[0, -Math.PI / 2, 0]}
            position={[corridorW / 2, corridorH / 2, 0]}
            receiveShadow
            material={materials.foyerWallPlaster}
          >
            <planeGeometry args={[corridorLength, corridorH]} />
          </mesh>

          {/* Warm Recessed Floor Cove Strips guiding toward Room 01 */}
          <mesh
            position={[-corridorW / 2 + 0.03, 0.04, 0]}
            material={materials.coveEmissive}
          >
            <boxGeometry args={[0.04, 0.03, corridorLength - 0.1]} />
          </mesh>
          <mesh
            position={[corridorW / 2 - 0.03, 0.04, 0]}
            material={materials.coveEmissive}
          >
            <boxGeometry args={[0.04, 0.03, corridorLength - 0.1]} />
          </mesh>

          {/* Corridor Ceiling Brass Accent Strip */}
          <mesh
            position={[0, corridorH - 0.03, 0]}
            material={materials.mutedBrass}
          >
            <boxGeometry args={[0.6, 0.04, corridorLength - 0.2]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
