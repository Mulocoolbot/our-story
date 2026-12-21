'use client';

import { useEffect, useMemo } from 'react';
import { useTexture } from '@react-three/drei';
import {
  MUSEUM_CC0_TEXTURE_PATHS,
  createMuseumMaterialSet,
} from '@/lib/museumMaterials';
import type { ComputedConnectorCorridor } from '@/lib/roomLayout';
import { useZoneActive } from '@/components/canvas/VisibilityZone';

export interface ConnectorCorridorProps {
  corridor: ComputedConnectorCorridor;
}

const ARCHWAY_HALF_THICKNESS = 0.18;
const END_WALL_DEPTH = 0.08;
const WALL_EPSILON = 0.02;

export function ConnectorCorridor({ corridor }: ConnectorCorridorProps) {
  const isZoneActive = useZoneActive();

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

  const width = corridor.maxX - corridor.minX;
  const length = corridor.zSouth - corridor.zNorth;
  const innerLength = Math.max(0.5, length - ARCHWAY_HALF_THICKNESS * 2);
  const centerX = (corridor.minX + corridor.maxX) / 2;
  const centerZ = (corridor.zSouth + corridor.zNorth) / 2;
  const { floorY, height } = corridor;

  const repeatX = Math.max(1, Math.round(width / 2));
  const repeatZ = Math.max(1, Math.round(length / 2));
  const wallRepeatY = Math.max(1, Math.round(height / 2));

  const materials = useMemo(
    () =>
      createMuseumMaterialSet({
        mode: 'cc0-textures',
        floorRepeat: [repeatX, repeatZ],
        wallRepeat: [repeatZ, wallRepeatY],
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
    [floorMaps, wallMaps, repeatX, repeatZ, wallRepeatY]
  );

  useEffect(() => {
    return () => {
      materials.dispose();
    };
  }, [materials]);

  const southWallZ =
    corridor.zSouth - ARCHWAY_HALF_THICKNESS + END_WALL_DEPTH / 2;
  const northWallZ =
    corridor.zNorth + ARCHWAY_HALF_THICKNESS - END_WALL_DEPTH / 2;

  const hubDoorMinX = corridor.hubDoorCenterX - corridor.hubDoorWidth / 2;
  const hubDoorMaxX = corridor.hubDoorCenterX + corridor.hubDoorWidth / 2;
  const southLeftW = Math.max(0, hubDoorMinX - corridor.minX);
  const southRightW = Math.max(0, corridor.maxX - hubDoorMaxX);
  const southLintelH = Math.max(0, height - corridor.hubDoorHeight);

  const wingDoorMinX = corridor.wingDoorCenterX - corridor.wingDoorWidth / 2;
  const wingDoorMaxX = corridor.wingDoorCenterX + corridor.wingDoorWidth / 2;
  const northLeftW = Math.max(0, wingDoorMinX - corridor.minX);
  const northRightW = Math.max(0, corridor.maxX - wingDoorMaxX);

  const legSouthLen = Math.max(0.2, length / 2);
  const legNorthLen = Math.max(0.2, length / 2);
  const lateralInlaySpan = Math.abs(
    corridor.wingDoorCenterX - corridor.hubDoorCenterX
  );
  const lateralInlayCenterX =
    (corridor.hubDoorCenterX + corridor.wingDoorCenterX) / 2;

  return (
    <group name={corridor.zoneId}>
      {/* Continuous Travertine Floor */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[centerX, floorY, centerZ]}
        receiveShadow
        material={materials.floorTravertine}
      >
        <planeGeometry args={[width, length]} />
      </mesh>

      {/* Guiding Muted Brass Floor Inlay Path from Hub Portal to Wing Entrance */}
      <mesh
        position={[
          corridor.hubDoorCenterX,
          floorY + 0.004,
          corridor.zSouth - legSouthLen / 2,
        ]}
        material={materials.mutedBrass}
      >
        <boxGeometry args={[0.026, 0.008, legSouthLen]} />
      </mesh>
      {lateralInlaySpan > 0.05 && (
        <mesh
          position={[lateralInlayCenterX, floorY + 0.004, centerZ]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[lateralInlaySpan + 0.026, 0.008, 0.026]} />
        </mesh>
      )}
      <mesh
        position={[
          corridor.wingDoorCenterX,
          floorY + 0.004,
          corridor.zNorth + legNorthLen / 2,
        ]}
        material={materials.mutedBrass}
      >
        <boxGeometry args={[0.026, 0.008, legNorthLen]} />
      </mesh>

      {/* Recessed Architectural Ceiling & Cove Guide */}
      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        position={[centerX, floorY + height, centerZ]}
        material={materials.architecturalTrim}
      >
        <planeGeometry args={[width, innerLength + 0.04]} />
      </mesh>
      <mesh
        position={[centerX, floorY + height - 0.06, centerZ]}
        material={materials.foyerWallPlaster}
      >
        <boxGeometry
          args={[Math.max(1.2, width - 0.9), 0.1, Math.max(0.8, innerLength - 0.8)]}
        />
      </mesh>
      <mesh
        position={[
          lateralInlayCenterX,
          floorY + height - 0.115,
          centerZ,
        ]}
        material={materials.coveEmissive}
      >
        <boxGeometry
          args={[Math.max(0.9, lateralInlaySpan + 0.8), 0.018, 0.06]}
        />
      </mesh>

      {/* Enclosed West & East Side Walls with Baseboards & Floor Cove Strips */}
      {([-1, 1] as const).map((sign) => {
        const wallX = sign === -1 ? corridor.minX : corridor.maxX;
        return (
          <group key={`corridor-side-${sign}`}>
            <mesh
              rotation={[0, sign === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
              position={[wallX, floorY + height / 2, centerZ]}
              receiveShadow
              material={materials.galleryWallPlaster}
            >
              <planeGeometry args={[innerLength + 0.04, height]} />
            </mesh>
            <mesh
              position={[wallX - sign * 0.03, floorY + 0.11, centerZ]}
              material={materials.architecturalTrim}
            >
              <boxGeometry args={[0.06, 0.22, innerLength + 0.04]} />
            </mesh>
            <mesh
              position={[wallX - sign * 0.065, floorY + 0.03, centerZ]}
              material={materials.coveEmissive}
            >
              <boxGeometry args={[0.018, 0.02, innerLength - 0.12]} />
            </mesh>
          </group>
        );
      })}

      {/* South End Wall Segmented Around Hub Doorway */}
      {southLeftW > WALL_EPSILON && (
        <group>
          <mesh
            position={[
              corridor.minX + southLeftW / 2,
              floorY + height / 2,
              southWallZ,
            ]}
            receiveShadow
            material={materials.galleryWallPlaster}
          >
            <boxGeometry args={[southLeftW, height, END_WALL_DEPTH]} />
          </mesh>
          <mesh
            position={[
              corridor.minX + southLeftW / 2,
              floorY + 0.11,
              southWallZ - 0.03,
            ]}
            material={materials.architecturalTrim}
          >
            <boxGeometry args={[southLeftW, 0.22, 0.06]} />
          </mesh>
          <mesh
            position={[
              corridor.minX + southLeftW / 2,
              floorY + 0.03,
              southWallZ - 0.06,
            ]}
            material={materials.coveEmissive}
          >
            <boxGeometry
              args={[Math.max(0.08, southLeftW - 0.12), 0.02, 0.018]}
            />
          </mesh>
        </group>
      )}
      {southRightW > WALL_EPSILON && (
        <group>
          <mesh
            position={[
              hubDoorMaxX + southRightW / 2,
              floorY + height / 2,
              southWallZ,
            ]}
            receiveShadow
            material={materials.galleryWallPlaster}
          >
            <boxGeometry args={[southRightW, height, END_WALL_DEPTH]} />
          </mesh>
          <mesh
            position={[
              hubDoorMaxX + southRightW / 2,
              floorY + 0.11,
              southWallZ - 0.03,
            ]}
            material={materials.architecturalTrim}
          >
            <boxGeometry args={[southRightW, 0.22, 0.06]} />
          </mesh>
          <mesh
            position={[
              hubDoorMaxX + southRightW / 2,
              floorY + 0.03,
              southWallZ - 0.06,
            ]}
            material={materials.coveEmissive}
          >
            <boxGeometry
              args={[Math.max(0.08, southRightW - 0.12), 0.02, 0.018]}
            />
          </mesh>
        </group>
      )}
      {southLintelH > WALL_EPSILON && (
        <mesh
          position={[
            corridor.hubDoorCenterX,
            floorY + corridor.hubDoorHeight + southLintelH / 2,
            southWallZ,
          ]}
          receiveShadow
          material={materials.galleryWallPlaster}
        >
          <boxGeometry
            args={[corridor.hubDoorWidth, southLintelH, END_WALL_DEPTH]}
          />
        </mesh>
      )}

      {!corridor.hasHubPortalFrame && (
        <group
          position={[
            corridor.hubDoorCenterX,
            floorY,
            corridor.zSouth - ARCHWAY_HALF_THICKNESS / 2,
          ]}
        >
          <mesh
            position={[
              -corridor.hubDoorWidth / 2,
              corridor.hubDoorHeight / 2,
              0,
            ]}
            material={materials.mutedBrass}
          >
            <boxGeometry
              args={[0.07, corridor.hubDoorHeight, ARCHWAY_HALF_THICKNESS]}
            />
          </mesh>
          <mesh
            position={[
              corridor.hubDoorWidth / 2,
              corridor.hubDoorHeight / 2,
              0,
            ]}
            material={materials.mutedBrass}
          >
            <boxGeometry
              args={[0.07, corridor.hubDoorHeight, ARCHWAY_HALF_THICKNESS]}
            />
          </mesh>
          <mesh
            position={[0, corridor.hubDoorHeight, 0]}
            material={materials.mutedBrass}
          >
            <boxGeometry
              args={[
                corridor.hubDoorWidth + 0.07,
                0.07,
                ARCHWAY_HALF_THICKNESS,
              ]}
            />
          </mesh>
          <mesh position={[0, 0.006, 0]} material={materials.mutedBrass}>
            <boxGeometry
              args={[
                corridor.hubDoorWidth - 0.04,
                0.012,
                ARCHWAY_HALF_THICKNESS,
              ]}
            />
          </mesh>
        </group>
      )}

      {/* North End Wall Segmented Around Wing Entrance Archway */}
      {northLeftW > WALL_EPSILON && (
        <group>
          <mesh
            position={[
              corridor.minX + northLeftW / 2,
              floorY + height / 2,
              northWallZ,
            ]}
            receiveShadow
            material={materials.galleryWallPlaster}
          >
            <boxGeometry args={[northLeftW, height, END_WALL_DEPTH]} />
          </mesh>
          <mesh
            position={[
              corridor.minX + northLeftW / 2,
              floorY + 0.11,
              northWallZ + 0.03,
            ]}
            material={materials.architecturalTrim}
          >
            <boxGeometry args={[northLeftW, 0.22, 0.06]} />
          </mesh>
          <mesh
            position={[
              corridor.minX + northLeftW / 2,
              floorY + 0.03,
              northWallZ + 0.06,
            ]}
            material={materials.coveEmissive}
          >
            <boxGeometry
              args={[Math.max(0.08, northLeftW - 0.12), 0.02, 0.018]}
            />
          </mesh>
        </group>
      )}
      {northRightW > WALL_EPSILON && (
        <group>
          <mesh
            position={[
              wingDoorMaxX + northRightW / 2,
              floorY + height / 2,
              northWallZ,
            ]}
            receiveShadow
            material={materials.galleryWallPlaster}
          >
            <boxGeometry args={[northRightW, height, END_WALL_DEPTH]} />
          </mesh>
          <mesh
            position={[
              wingDoorMaxX + northRightW / 2,
              floorY + 0.11,
              northWallZ + 0.03,
            ]}
            material={materials.architecturalTrim}
          >
            <boxGeometry args={[northRightW, 0.22, 0.06]} />
          </mesh>
          <mesh
            position={[
              wingDoorMaxX + northRightW / 2,
              floorY + 0.03,
              northWallZ + 0.06,
            ]}
            material={materials.coveEmissive}
          >
            <boxGeometry
              args={[Math.max(0.08, northRightW - 0.12), 0.02, 0.018]}
            />
          </mesh>
        </group>
      )}

      {/* Lightweight Non-Shadow Warm Corridor Fill Light */}
      <pointLight
        position={[centerX, floorY + height - 0.35, centerZ]}
        intensity={isZoneActive ? 2.2 : 0}
        distance={12}
        decay={2}
        color="#F3D9B2"
      />
    </group>
  );
}
