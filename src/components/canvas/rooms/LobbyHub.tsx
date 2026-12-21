'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import { Text, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { DEFAULT_FLOOR, type RoomConfig } from '@/data/rooms.config';
import { audioManager } from '@/lib/audioManager';
import {
  DRACO_DECODER_PATH,
  LOBBY_HUB_GLB,
  configureGltfDecoder,
} from '@/lib/gltfLoaderConfig';
import {
  type MuseumMaterialSet,
  createMuseumMaterialSet,
} from '@/lib/museumMaterials';
import {
  type ComputedHubLayout,
  type ComputedRoom,
  HUB_PORTAL_HEIGHT,
  getHubPortalPlacements,
} from '@/lib/roomLayout';
import { CAMERA_RADIUS } from '@/lib/spatialCollision';
import {
  MonumentRailLight,
  SkylightDiffuserPanel,
} from '@/components/canvas/fixtures/LightFixtures';
import {
  GlbErrorBoundary,
  disposeClonedGlbScene,
  prepareClonedGlbScene,
} from '@/components/canvas/GlbModelBoundary';
import { MuseumDirectoryMap } from '@/components/canvas/rooms/MuseumDirectoryMap';
import { useZoneActive } from '@/components/canvas/VisibilityZone';
import {
  DustMotes,
  type DustLightVolume,
} from '@/components/canvas/shaders/DustMotes';
import { GalleryWallWash } from '@/components/canvas/shaders/GalleryWallWash';
import { VolumetricLightShaft } from '@/components/canvas/shaders/VolumetricLightShaft';
import { useMuseumStore } from '@/store/useMuseumStore';

configureGltfDecoder();

export interface LobbyHubProps {
  hub?: ComputedHubLayout;
  wings?: readonly ComputedRoom[];
  rooms?: readonly RoomConfig[];
}

const NOOP_RAYCAST = () => null;
const DRAG_CLICK_THRESHOLD_PX = 5;

const SKYLIGHT_WIDTH = 5.4;
const SKYLIGHT_DEPTH = 4.8;
const SKYLIGHT_CENTER_Z = -0.5;
const GLB_BACK_OPENING_HALF_W = 7.25;

interface LobbyHubGlbModelProps {
  onActiveChange: (active: boolean) => void;
}

function LobbyHubGlbModel({ onActiveChange }: LobbyHubGlbModelProps) {
  const { scene } = useGLTF(LOBBY_HUB_GLB, DRACO_DECODER_PATH);
  const clonedScene = useMemo(() => prepareClonedGlbScene(scene), [scene]);

  useEffect(() => {
    onActiveChange(true);
    return () => {
      onActiveChange(false);
    };
  }, [onActiveChange]);

  useEffect(() => {
    return () => {
      disposeClonedGlbScene(clonedScene);
    };
  }, [clonedScene]);

  return <primitive object={clonedScene} />;
}

interface ProceduralLobbyFallbackProps {
  width: number;
  height: number;
  depth: number;
  sideWallDepth: number;
  sideWallCenterZ: number;
  skyFrontZ: number;
  skyBackZ: number;
  frontCeilingDepth: number;
  backCeilingDepth: number;
  sideCeilingWidth: number;
  cornerPilasterPositions: Array<[number, number]>;
  materials: MuseumMaterialSet;
}

function ProceduralLobbyFallback({
  width,
  height,
  depth,
  sideWallDepth,
  sideWallCenterZ,
  skyFrontZ,
  skyBackZ,
  frontCeilingDepth,
  backCeilingDepth,
  sideCeilingWidth,
  cornerPilasterPositions,
  materials,
}: ProceduralLobbyFallbackProps) {
  const backWallZ = -depth / 2;

  return (
    <group name="lobby-hub-procedural-fallback">
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        receiveShadow
        material={materials.floorTravertine}
      >
        <planeGeometry args={[width, depth]} />
      </mesh>

      <mesh position={[0, 0.004, skyFrontZ]} material={materials.mutedBrass}>
        <boxGeometry args={[SKYLIGHT_WIDTH + 0.8, 0.008, 0.028]} />
      </mesh>
      <mesh position={[0, 0.004, skyBackZ]} material={materials.mutedBrass}>
        <boxGeometry args={[SKYLIGHT_WIDTH + 0.8, 0.008, 0.028]} />
      </mesh>
      {([-1.6, 1.6] as const).map((x) => (
        <mesh
          key={`hub-runner-inlay-${x}`}
          position={[x, 0.004, 4.8]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[0.026, 0.008, 5.2]} />
        </mesh>
      ))}

      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, height, skyFrontZ + frontCeilingDepth / 2]}
        material={materials.architecturalTrim}
      >
        <planeGeometry args={[width, frontCeilingDepth]} />
      </mesh>
      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, height, backWallZ + backCeilingDepth / 2]}
        material={materials.architecturalTrim}
      >
        <planeGeometry args={[width, backCeilingDepth]} />
      </mesh>
      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        position={[
          -(SKYLIGHT_WIDTH / 2 + sideCeilingWidth / 2),
          height,
          SKYLIGHT_CENTER_Z,
        ]}
        material={materials.architecturalTrim}
      >
        <planeGeometry args={[sideCeilingWidth, SKYLIGHT_DEPTH]} />
      </mesh>
      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        position={[
          SKYLIGHT_WIDTH / 2 + sideCeilingWidth / 2,
          height,
          SKYLIGHT_CENTER_Z,
        ]}
        material={materials.architecturalTrim}
      >
        <planeGeometry args={[sideCeilingWidth, SKYLIGHT_DEPTH]} />
      </mesh>

      <group position={[0, height, SKYLIGHT_CENTER_Z]}>
        <mesh position={[0, 0.45, 0]} material={materials.skylightDiffuser}>
          <boxGeometry args={[SKYLIGHT_WIDTH, 0.06, SKYLIGHT_DEPTH]} />
        </mesh>
        <mesh
          position={[0, 0.22, SKYLIGHT_DEPTH / 2]}
          material={materials.foyerWallPlaster}
        >
          <boxGeometry args={[SKYLIGHT_WIDTH + 0.16, 0.46, 0.14]} />
        </mesh>
        <mesh
          position={[0, 0.22, -SKYLIGHT_DEPTH / 2]}
          material={materials.foyerWallPlaster}
        >
          <boxGeometry args={[SKYLIGHT_WIDTH + 0.16, 0.46, 0.14]} />
        </mesh>
        <mesh
          position={[-SKYLIGHT_WIDTH / 2, 0.22, 0]}
          material={materials.foyerWallPlaster}
        >
          <boxGeometry args={[0.14, 0.46, SKYLIGHT_DEPTH]} />
        </mesh>
        <mesh
          position={[SKYLIGHT_WIDTH / 2, 0.22, 0]}
          material={materials.foyerWallPlaster}
        >
          <boxGeometry args={[0.14, 0.46, SKYLIGHT_DEPTH]} />
        </mesh>
        <mesh
          position={[0, 0.02, SKYLIGHT_DEPTH / 2 - 0.04]}
          material={materials.coveEmissive}
        >
          <boxGeometry args={[SKYLIGHT_WIDTH - 0.1, 0.025, 0.03]} />
        </mesh>
        <mesh
          position={[0, 0.02, -SKYLIGHT_DEPTH / 2 + 0.04]}
          material={materials.coveEmissive}
        >
          <boxGeometry args={[SKYLIGHT_WIDTH - 0.1, 0.025, 0.03]} />
        </mesh>
      </group>

      {([-1, 1] as const).map((sign) => (
        <group
          key={`hub-side-wall-${sign}`}
          position={[sign * (width / 2), 0, sideWallCenterZ]}
        >
          <mesh
            rotation={[0, sign === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
            position={[0, height / 2, 0]}
            receiveShadow
            material={materials.foyerWallPlaster}
          >
            <planeGeometry args={[sideWallDepth, height]} />
          </mesh>
          <mesh
            position={[-sign * 0.05, 0.1, 0]}
            material={materials.architecturalTrim}
          >
            <boxGeometry args={[0.1, 0.2, sideWallDepth]} />
          </mesh>
          <mesh
            position={[-sign * 0.05, height - 0.12, 0]}
            material={materials.architecturalTrim}
          >
            <boxGeometry args={[0.12, 0.24, sideWallDepth]} />
          </mesh>
          {([-3.6, 3.2] as const).map((panelZ, pIdx) => (
            <group
              key={`hub-wall-panel-${sign}-${pIdx}`}
              position={[-sign * 0.04, 2.75, panelZ]}
            >
              <mesh material={materials.recessWallPlaster}>
                <boxGeometry args={[0.06, 3.4, 4.4]} />
              </mesh>
              <mesh
                position={[-sign * 0.03, 1.7, 0]}
                material={materials.mutedBrass}
              >
                <boxGeometry args={[0.02, 0.024, 4.44]} />
              </mesh>
              <mesh
                position={[-sign * 0.03, -1.7, 0]}
                material={materials.mutedBrass}
              >
                <boxGeometry args={[0.02, 0.024, 4.44]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {cornerPilasterPositions.map(([px, pz], idx) => (
        <group key={`hub-pilaster-${idx}`} position={[px, 0, pz]}>
          <mesh
            position={[0, 0.12, 0]}
            castShadow
            receiveShadow
            material={materials.architecturalTrim}
          >
            <boxGeometry args={[0.56, 0.24, 0.56]} />
          </mesh>
          <mesh position={[0, 0.25, 0]} material={materials.mutedBrass}>
            <boxGeometry args={[0.52, 0.024, 0.52]} />
          </mesh>
          <mesh
            position={[0, height / 2, 0]}
            castShadow
            receiveShadow
            material={materials.foyerWallPlaster}
          >
            <boxGeometry args={[0.44, height - 0.48, 0.44]} />
          </mesh>
          <mesh position={[0, height - 0.24, 0]} material={materials.mutedBrass}>
            <boxGeometry args={[0.52, 0.024, 0.52]} />
          </mesh>
          <mesh
            position={[0, height - 0.11, 0]}
            material={materials.architecturalTrim}
          >
            <boxGeometry args={[0.58, 0.22, 0.58]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

interface HubWingPortalProps {
  wing: ComputedRoom;
  x: number;
  z: number;
  width: number;
  height: number;
  isOpen: boolean;
  isZoneActive: boolean;
  materials: MuseumMaterialSet;
  onEnterWing: (roomId: string) => void;
}

function HubWingPortal({
  wing,
  x,
  z,
  width,
  height,
  isOpen,
  isZoneActive,
  materials,
  onEnterWing,
}: HubWingPortalProps) {
  const [hovered, setHovered] = useState(false);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const activeHovered = isZoneActive && hovered;

  useEffect(() => {
    document.body.style.cursor = activeHovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [activeHovered]);

  const activeBrass = activeHovered
    ? materials.mutedBrassHover
    : materials.mutedBrass;
  const interactiveRaycast = isZoneActive
    ? THREE.Mesh.prototype.raycast
    : NOOP_RAYCAST;

  const handlePointerDown = (event: ThreeEvent<PointerEvent>) => {
    if (!isZoneActive) return;
    pointerDownRef.current = { x: event.clientX, y: event.clientY };
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (!isZoneActive) return;
    event.stopPropagation();
    const down = pointerDownRef.current;
    pointerDownRef.current = null;

    if (down) {
      const distance = Math.hypot(
        event.clientX - down.x,
        event.clientY - down.y
      );
      if (distance > DRAG_CLICK_THRESHOLD_PX) {
        return;
      }
    }

    onEnterWing(wing.id);
  };

  return (
    <group
      name={`hub-portal-${wing.id}`}
      position={[x, 0, z]}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      onPointerOver={(e) => {
        if (!isZoneActive) return;
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
      }}
    >
      {/* Recessed Dark Threshold Backing (Hidden once portal is open to reveal Connector Corridor) */}
      {!isOpen && (
        <mesh
          position={[0, height / 2, 0.21]}
          raycast={interactiveRaycast}
          material={materials.recessWallPlaster}
        >
          <boxGeometry args={[width, height, 0.05]} />
        </mesh>
      )}

      {/* Full-Depth Brushed Muted Brass Portal Arch Frame & Floor Threshold Saddle */}
      <mesh
        position={[-width / 2, height / 2, 0]}
        raycast={interactiveRaycast}
        material={activeBrass}
      >
        <boxGeometry args={[0.09, height, 0.44]} />
      </mesh>
      <mesh
        position={[width / 2, height / 2, 0]}
        raycast={interactiveRaycast}
        material={activeBrass}
      >
        <boxGeometry args={[0.09, height, 0.44]} />
      </mesh>
      <mesh
        position={[0, height, 0]}
        raycast={interactiveRaycast}
        material={activeBrass}
      >
        <boxGeometry args={[width + 0.09, 0.09, 0.44]} />
      </mesh>
      <mesh
        position={[0, 0.006, 0]}
        raycast={interactiveRaycast}
        material={activeBrass}
      >
        <boxGeometry args={[width - 0.06, 0.012, 0.44]} />
      </mesh>

      {/* Warm Threshold Cove Strips (Hub & Corridor Faces) */}
      <mesh
        position={[0, height - 0.07, 0.22]}
        raycast={NOOP_RAYCAST}
        material={materials.coveEmissive}
      >
        <boxGeometry args={[width - 0.16, 0.024, 0.02]} />
      </mesh>
      <mesh
        position={[0, height - 0.07, -0.22]}
        raycast={NOOP_RAYCAST}
        material={materials.coveEmissive}
      >
        <boxGeometry args={[width - 0.16, 0.024, 0.02]} />
      </mesh>
      <mesh
        position={[0, 0.025, 0.23]}
        raycast={NOOP_RAYCAST}
        material={materials.coveEmissive}
      >
        <boxGeometry args={[width - 0.14, 0.018, 0.04]} />
      </mesh>

      {/* Interior Portal Callout */}
      {!isOpen && (
        <>
          <Text
            raycast={NOOP_RAYCAST}
            sdfGlyphSize={64}
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, 1.92, 0.25]}
            fontSize={0.075}
            color={hovered ? '#FFFFFF' : '#F4F2EE'}
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.14}
            maxWidth={width - 0.35}
            textAlign="center"
          >
            {wing.config.title}
          </Text>
          <Text
            raycast={NOOP_RAYCAST}
            sdfGlyphSize={64}
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, 1.56, 0.25]}
            fontSize={0.056}
            color={hovered ? '#F4F2EE' : '#A68A64'}
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.18}
          >
            ENTER WING
          </Text>
        </>
      )}

      {/* Overhead Brass-Trimmed Wing Header Plaque */}
      <group position={[0, height + 0.48, 0.22]}>
        <mesh material={materials.plaqueBacking}>
          <boxGeometry args={[width * 0.9, 0.44, 0.04]} />
        </mesh>
        <mesh position={[0, 0.21, 0.015]} material={activeBrass}>
          <boxGeometry args={[width * 0.92, 0.018, 0.015]} />
        </mesh>
        <mesh position={[0, -0.21, 0.015]} material={activeBrass}>
          <boxGeometry args={[width * 0.92, 0.018, 0.015]} />
        </mesh>
        <Text
          raycast={NOOP_RAYCAST}
          sdfGlyphSize={64}
          font="/fonts/jetbrains-mono-latin-400.woff"
          position={[0, 0.075, 0.026]}
          fontSize={0.068}
          color="#A68A64"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.18}
        >
          {wing.config.code}
        </Text>
        <Text
          raycast={NOOP_RAYCAST}
          sdfGlyphSize={64}
          font="/fonts/jetbrains-mono-latin-400.woff"
          position={[0, -0.075, 0.026]}
          fontSize={0.058}
          color="#F4F2EE"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.1}
          maxWidth={width * 0.82}
        >
          {wing.config.locationTag}
        </Text>
      </group>
    </group>
  );
}

export function LobbyHub({ hub, wings, rooms }: LobbyHubProps) {
  const isZoneActive = useZoneActive();
  const [isGlbActive, setIsGlbActive] = useState(false);
  const storeLayout = useMuseumStore((state) => state.layout);
  const storeRooms = useMuseumStore((state) => state.rooms);
  const activeRoomId = useMuseumStore((state) => state.activeRoomId);
  const targetRoomId = useMuseumStore((state) => state.targetRoomId);
  const resolvedHub = hub ?? storeLayout.hub;
  const resolvedWings = wings ?? storeLayout.wings;
  const resolvedRooms = rooms ?? storeRooms;

  const enterRoom = useMuseumStore((state) => state.enterRoom);
  const setHasInteractedAudio = useMuseumStore(
    (state) => state.setHasInteractedAudio
  );

  const materials = useMemo(
    () =>
      createMuseumMaterialSet({
        mode: 'cc0-textures',
        floorRepeat: [4, 4],
        wallRepeat: [3, 1],
        anisotropy: 8,
      }),
    []
  );

  useEffect(() => {
    return () => {
      materials.dispose();
    };
  }, [materials]);

  const [width, height, depth] = resolvedHub.dimensions;

  // End side walls and ceiling flush against the interior face of MuseumExterior (world z = 5.65 -> local z = 7.65)
  const frontInteriorZ = 7.65;
  const backWallZ = -depth / 2;
  const sideWallDepth = frontInteriorZ - backWallZ;
  const sideWallCenterZ = (frontInteriorZ + backWallZ) / 2;

  // Skylight coffered ceiling geometry
  const skyFrontZ = SKYLIGHT_CENTER_Z + SKYLIGHT_DEPTH / 2;
  const skyBackZ = SKYLIGHT_CENTER_Z - SKYLIGHT_DEPTH / 2;
  const frontCeilingDepth = frontInteriorZ - skyFrontZ;
  const backCeilingDepth = skyBackZ - backWallZ;
  const sideCeilingWidth = (width - SKYLIGHT_WIDTH) / 2;

  const cornerPilasterX = width / 2 - 0.45;
  const cornerPilasterPositions: [number, number][] = [
    [-cornerPilasterX, frontInteriorZ - 0.5],
    [cornerPilasterX, frontInteriorZ - 0.5],
    [-cornerPilasterX, backWallZ + 0.55],
    [cornerPilasterX, backWallZ + 0.55],
  ];

  const floor1Wings = useMemo(
    () => resolvedWings.filter((wing) => wing.floor === DEFAULT_FLOOR),
    [resolvedWings]
  );
  const { xs: portalXs, portalWidth } = useMemo(
    () => getHubPortalPlacements(floor1Wings.length),
    [floor1Wings.length]
  );
  const effectivePortalWidth = Math.max(
    portalWidth,
    (CAMERA_RADIUS + 0.25) * 2
  );

  const backWallSegments = useMemo(() => {
    const hubHalfW = width / 2;
    if (floor1Wings.length === 0) {
      return {
        piers: [{ minX: -hubHalfW, maxX: hubHalfW }],
        lintels: [] as Array<{ wingId: string; minX: number; maxX: number }>,
      };
    }

    const halfOpenW = effectivePortalWidth / 2;
    const openings = floor1Wings
      .map((wing, idx) => {
        const px = portalXs[idx] ?? 0;
        return {
          wingId: wing.id,
          minX: Math.max(-hubHalfW, px - halfOpenW),
          maxX: Math.min(hubHalfW, px + halfOpenW),
        };
      })
      .sort((a, b) => a.minX - b.minX);

    const piers: Array<{ minX: number; maxX: number }> = [];
    const lintels: Array<{ wingId: string; minX: number; maxX: number }> = [];
    let cursorX = -hubHalfW;

    for (const opening of openings) {
      if (opening.minX > cursorX + 0.05) {
        piers.push({ minX: cursorX, maxX: opening.minX });
      }
      const lintelMinX = Math.max(cursorX, opening.minX);
      if (opening.maxX > lintelMinX + 0.05) {
        lintels.push({
          wingId: opening.wingId,
          minX: lintelMinX,
          maxX: opening.maxX,
        });
      }
      cursorX = Math.max(cursorX, opening.maxX);
    }

    if (cursorX < hubHalfW - 0.05) {
      piers.push({ minX: cursorX, maxX: hubHalfW });
    }

    return { piers, lintels };
  }, [effectivePortalWidth, floor1Wings, portalXs, width]);

  const localMapPos: [number, number, number] = [
    resolvedHub.mapPosition[0] - resolvedHub.origin[0],
    0,
    resolvedHub.mapPosition[2] - resolvedHub.origin[2],
  ];

  const hubOriginX = resolvedHub.origin[0];
  const hubOriginZ = resolvedHub.origin[2];
  const mapPosX = resolvedHub.mapPosition[0];
  const mapPosZ = resolvedHub.mapPosition[2];

  const hubLightVolumes = useMemo<DustLightVolume[]>(
    () => [
      {
        center: [hubOriginX, height * 0.5, hubOriginZ + SKYLIGHT_CENTER_Z],
        radius: 2.85,
        height: 6.2,
      },
      {
        center: [mapPosX, 1.75, mapPosZ + 0.35],
        radius: 1.55,
        height: 2.4,
      },
    ],
    [hubOriginX, hubOriginZ, mapPosX, mapPosZ, height]
  );

  // Minimalist rear-east staircase coordinates (10 treads climbing toward -Z)
  const stairSteps = useMemo(() => {
    const count = 10;
    const startZ = -3.4;
    const stepDZ = -0.36;
    const startY = 0.24;
    const stepDY = 0.24;
    return Array.from({ length: count }, (_, idx) => ({
      y: startY + idx * stepDY,
      z: startZ + idx * stepDZ,
    }));
  }, []);

  const stairRise = 2.64 - 0.24;
  const stairRun = 3.6;
  const handrailLength = Math.hypot(stairRise, stairRun);
  const handrailPitch = Math.atan2(stairRise, stairRun);

  const handleGlbActiveChange = useCallback((active: boolean) => {
    setIsGlbActive(active);
  }, []);

  const handleGlbError = useCallback(() => {
    setIsGlbActive(false);
  }, []);

  const handleEnterWing = (roomId: string) => {
    audioManager.playArtifactClick();
    setHasInteractedAudio(true);
    enterRoom(roomId);
  };

  const lobbyFallback = (
    <ProceduralLobbyFallback
      width={width}
      height={height}
      depth={depth}
      sideWallDepth={sideWallDepth}
      sideWallCenterZ={sideWallCenterZ}
      skyFrontZ={skyFrontZ}
      skyBackZ={skyBackZ}
      frontCeilingDepth={frontCeilingDepth}
      backCeilingDepth={backCeilingDepth}
      sideCeilingWidth={sideCeilingWidth}
      cornerPilasterPositions={cornerPilasterPositions}
      materials={materials}
    />
  );

  return (
    <group name="lobby-hub" position={resolvedHub.origin} visible={isZoneActive}>
      <GlbErrorBoundary fallback={lobbyFallback} onError={handleGlbError}>
        <Suspense fallback={lobbyFallback}>
          <LobbyHubGlbModel onActiveChange={handleGlbActiveChange} />
        </Suspense>
      </GlbErrorBoundary>

      {/* Directional Floor Brass Inlays Leading Toward Each Dynamic Wing Portal */}
      {portalXs.map((px, idx) => (
        <mesh
          key={`portal-floor-inlay-${idx}`}
          position={[px, 0.005, -5.8]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[0.026, 0.008, 3.8]} />
        </mesh>
      ))}

      {/* Skylight Diffuser Panel, Volumetric Shaft, Floor Pool & Tyndall Dust Motes */}
      <SkylightDiffuserPanel
        position={[0, height + 0.36, SKYLIGHT_CENTER_Z]}
        size={[SKYLIGHT_WIDTH - 0.08, SKYLIGHT_DEPTH - 0.08]}
        active={isZoneActive}
      />
      <VolumetricLightShaft
        variant="skylight"
        position={[0, 3.38, SKYLIGHT_CENTER_Z]}
        topRadius={2.35}
        bottomRadius={3.45}
        height={6.64}
        opacity={0.105}
        active={isZoneActive}
      />
      <GalleryWallWash
        variant="floor-pool"
        shape="rect"
        position={[0, 0.012, SKYLIGHT_CENTER_Z]}
        size={[6.4, 5.8]}
        opacity={0.13}
        active={isZoneActive}
        name="hub-skylight-floor-pool"
      />
      <DustMotes
        count={130}
        bounds={[11.0, 5.6, 10.5]}
        position={[0, 3.0, -1.2]}
        opacity={0.5}
        lightVolumes={hubLightVolumes}
        name="hub-dust-motes"
      />

      {/* Segmented Back Wall & Directly Clickable Gallery Wing Portals */}
      <group name="hub-back-wall">
        {backWallSegments.piers.map((pier, idx) => {
          const minX = isGlbActive
            ? Math.max(pier.minX, -GLB_BACK_OPENING_HALF_W)
            : pier.minX;
          const maxX = isGlbActive
            ? Math.min(pier.maxX, GLB_BACK_OPENING_HALF_W)
            : pier.maxX;
          const pierW = maxX - minX;
          if (pierW <= 0.02) {
            return null;
          }
          const pierCenterX = (minX + maxX) / 2;
          const pierHeight = isGlbActive ? HUB_PORTAL_HEIGHT : height;
          const pierDepth = isGlbActive ? 0.352 : 0.36;
          return (
            <group key={`hub-back-pier-${idx}`}>
              <mesh
                position={[pierCenterX, pierHeight / 2, backWallZ]}
                receiveShadow
                castShadow
                material={materials.foyerWallPlaster}
              >
                <boxGeometry args={[pierW, pierHeight, pierDepth]} />
              </mesh>
              <mesh
                position={[pierCenterX, 0.1, backWallZ + 0.205]}
                material={materials.architecturalTrim}
              >
                <boxGeometry args={[pierW, 0.2, 0.07]} />
              </mesh>
            </group>
          );
        })}

        {!isGlbActive &&
          backWallSegments.lintels.map((lintel) => {
            const lintelW = lintel.maxX - lintel.minX;
            const lintelH = height - HUB_PORTAL_HEIGHT;
            const lintelCenterX = (lintel.minX + lintel.maxX) / 2;
            return (
              <mesh
                key={`hub-back-lintel-${lintel.wingId}`}
                position={[
                  lintelCenterX,
                  HUB_PORTAL_HEIGHT + lintelH / 2,
                  backWallZ,
                ]}
                receiveShadow
                castShadow
                material={materials.foyerWallPlaster}
              >
                <boxGeometry args={[lintelW, lintelH, 0.36]} />
              </mesh>
            );
          })}

        {floor1Wings.map((wing, idx) => (
          <HubWingPortal
            key={wing.id}
            wing={wing}
            x={portalXs[idx] ?? 0}
            z={backWallZ}
            width={effectivePortalWidth}
            height={HUB_PORTAL_HEIGHT}
            isOpen={targetRoomId === wing.id || activeRoomId === wing.id}
            isZoneActive={isZoneActive}
            materials={materials}
            onEnterWing={handleEnterWing}
          />
        ))}
      </group>

      {/* Minimalist Rear-East Staircase Reserved for Future Floor 2 */}
      <group name="hub-future-staircase">
        {stairSteps.map((step, idx) => (
          <group
            key={`hub-stair-tread-${idx}`}
            position={[7.15, step.y, step.z]}
          >
            <mesh
              castShadow
              receiveShadow
              material={materials.architecturalTrim}
            >
              <boxGeometry args={[1.25, 0.08, 0.34]} />
            </mesh>
            <mesh position={[0, 0.044, 0.16]} material={materials.mutedBrass}>
              <boxGeometry args={[1.26, 0.012, 0.024]} />
            </mesh>
          </group>
        ))}

        {/* Upper Mezzanine Landing Slab */}
        <mesh
          position={[6.95, 2.88, -7.55]}
          castShadow
          receiveShadow
          material={materials.architecturalTrim}
        >
          <boxGeometry args={[1.65, 0.14, 1.3]} />
        </mesh>
        <mesh position={[6.14, 2.955, -7.55]} material={materials.mutedBrass}>
          <boxGeometry args={[0.024, 0.016, 1.32]} />
        </mesh>

        {/* Minimalist Brushed Brass Balusters & Handrail */}
        {([0, 3, 6, 9] as const).map((stepIdx) => {
          const step = stairSteps[stepIdx];
          return (
            <mesh
              key={`hub-baluster-${stepIdx}`}
              position={[6.55, step.y + 0.45, step.z]}
              material={materials.mutedBrass}
            >
              <boxGeometry args={[0.024, 0.9, 0.024]} />
            </mesh>
          );
        })}
        <mesh
          position={[6.55, 2.34, -5.2]}
          rotation={[handrailPitch, 0, 0]}
          material={materials.mutedBrass}
        >
          <boxGeometry args={[0.04, 0.04, handrailLength]} />
        </mesh>

        {/* Mezzanine Future Expansion Plaque */}
        <group position={[6.95, 3.62, -7.76]}>
          <mesh material={materials.plaqueBacking}>
            <boxGeometry args={[1.55, 0.36, 0.04]} />
          </mesh>
          <mesh position={[0, 0.17, 0.015]} material={materials.mutedBrass}>
            <boxGeometry args={[1.57, 0.014, 0.015]} />
          </mesh>
          <mesh position={[0, -0.17, 0.015]} material={materials.mutedBrass}>
            <boxGeometry args={[1.57, 0.014, 0.015]} />
          </mesh>
          <Text
            raycast={NOOP_RAYCAST}
            sdfGlyphSize={64}
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, 0.05, 0.026]}
            fontSize={0.062}
            color="#A68A64"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.14}
          >
            FLOOR 02
          </Text>
          <Text
            raycast={NOOP_RAYCAST}
            sdfGlyphSize={64}
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, -0.075, 0.026]}
            fontSize={0.048}
            color="#F4F2EE"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.12}
          >
            FUTURE EXPANSION
          </Text>
        </group>
      </group>

      {/* Centerpiece Diegetic 3D Museum Directory Map */}
      <MuseumDirectoryMap
        position={localMapPos}
        rotationY={resolvedHub.mapRotationY}
        rooms={resolvedRooms}
        materials={materials}
        hidePedestal={isGlbActive}
      />

      {/* Motivated Gallery Rail Light illuminating the Directory Map */}
      <MonumentRailLight
        position={[localMapPos[0], 2.71, localMapPos[2] + 0.03]}
        width={2.48}
        rotationY={resolvedHub.mapRotationY}
        armDepth={0.34}
        emitLight
        intensity={2.8}
        active={isZoneActive}
      />
    </group>
  );
}
