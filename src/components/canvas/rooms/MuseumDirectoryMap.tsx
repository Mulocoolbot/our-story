'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { type RoomConfig } from '@/data/rooms.config';
import { audioManager } from '@/lib/audioManager';
import {
  type MuseumMaterialSet,
  createMuseumMaterialSet,
} from '@/lib/museumMaterials';
import { Vec3 } from '@/lib/roomLayout';
import { useZoneActive } from '@/components/canvas/VisibilityZone';
import { useMuseumStore } from '@/store/useMuseumStore';

export interface MuseumDirectoryMapProps {
  position?: Vec3;
  rotationY?: number;
  rooms?: readonly RoomConfig[];
  materials?: MuseumMaterialSet;
  hidePedestal?: boolean;
}

const NOOP_RAYCAST = () => null;
const DRAG_CLICK_THRESHOLD_PX = 5;

const BOARD_WIDTH = 2.76;
const BOARD_HEIGHT = 2.02;
const BOARD_CENTER_Y = 1.69;
const GLASS_WIDTH = 2.62;
const GLASS_HEIGHT = 1.92;
const ROW_HIT_WIDTH = 2.38;

export function MuseumDirectoryMap({
  position,
  rotationY,
  rooms: propRooms,
  materials: externalMaterials,
  hidePedestal = false,
}: MuseumDirectoryMapProps) {
  const isZoneActive = useZoneActive();
  const storeRooms = useMuseumStore((state) => state.rooms);
  const storeLayout = useMuseumStore((state) => state.layout);
  const isMuseumDataLoaded = useMuseumStore(
    (state) => state.isMuseumDataLoaded
  );
  const curator = useMuseumStore((state) => state.curator);
  const rooms = propRooms ?? storeRooms;
  const enterRoom = useMuseumStore((state) => state.enterRoom);
  const setHasInteractedAudio = useMuseumStore(
    (state) => state.setHasInteractedAudio
  );

  const [hoveredRoomId, setHoveredRoomId] = useState<string | null>(null);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);

  const ownMaterials = useMemo(
    () =>
      externalMaterials
        ? null
        : createMuseumMaterialSet({ mode: 'cc0-textures' }),
    [externalMaterials]
  );

  const materials = externalMaterials ?? ownMaterials!;

  const boardMaterials = useMemo(() => {
    const obsidianGlass = new THREE.MeshStandardMaterial({
      color: '#0F0E0D',
      roughness: 0.22,
      metalness: 0.35,
      transparent: true,
      opacity: 0.94,
    });
    const rowHoverFill = new THREE.MeshBasicMaterial({
      color: '#A68A64',
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    });
    const hitPlane = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    return {
      obsidianGlass,
      rowHoverFill,
      hitPlane,
      dispose: () => {
        obsidianGlass.dispose();
        rowHoverFill.dispose();
        hitPlane.dispose();
      },
    };
  }, []);

  useEffect(() => {
    return () => {
      ownMaterials?.dispose();
    };
  }, [ownMaterials]);

  useEffect(() => {
    return () => {
      boardMaterials.dispose();
    };
  }, [boardMaterials]);

  const activeHoveredRoomId = isZoneActive ? hoveredRoomId : null;

  useEffect(() => {
    document.body.style.cursor = activeHoveredRoomId ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [activeHoveredRoomId]);

  const resolvedPosition: Vec3 = position ?? [
    storeLayout.hub.mapPosition[0],
    0,
    storeLayout.hub.mapPosition[2],
  ];
  const resolvedRotationY = rotationY ?? storeLayout.hub.mapRotationY;

  const rowHeight = Math.min(0.38, 0.9 / Math.max(1, rooms.length));
  const rowStep = rowHeight + 0.04;
  const rowsTopY = 1.86;
  const showLocationCaption = rowHeight >= 0.3;

  const handleRowPointerDown = (event: ThreeEvent<PointerEvent>) => {
    pointerDownRef.current = { x: event.clientX, y: event.clientY };
  };

  const handleRowClick = (
    event: ThreeEvent<MouseEvent>,
    roomId: string
  ) => {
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

    audioManager.playArchitecturalClickFoley();
    setHasInteractedAudio(true);
    enterRoom(roomId);
  };

  return (
    <group
      name="museum-directory-map"
      position={resolvedPosition}
      rotation={[0, resolvedRotationY, 0]}
    >
      {!hidePedestal && (
        <>
          <mesh
            position={[0, 0.07, 0]}
            castShadow
            receiveShadow
            material={materials.architecturalTrim}
          >
            <boxGeometry args={[2.46, 0.14, 0.72]} />
          </mesh>
          <mesh
            position={[0, 0.41, 0]}
            castShadow
            receiveShadow
            material={materials.recessWallPlaster}
          >
            <boxGeometry args={[2.18, 0.54, 0.42]} />
          </mesh>
          <mesh position={[0, 0.68, 0]} material={materials.mutedBrass}>
            <boxGeometry args={[2.24, 0.03, 0.46]} />
          </mesh>
        </>
      )}

      {/* Outer Brushed Muted Brass Frame */}
      <mesh
        position={[-BOARD_WIDTH / 2 + 0.035, BOARD_CENTER_Y, 0]}
        castShadow
        material={materials.mutedBrass}
      >
        <boxGeometry args={[0.07, BOARD_HEIGHT, 0.1]} />
      </mesh>
      <mesh
        position={[BOARD_WIDTH / 2 - 0.035, BOARD_CENTER_Y, 0]}
        castShadow
        material={materials.mutedBrass}
      >
        <boxGeometry args={[0.07, BOARD_HEIGHT, 0.1]} />
      </mesh>
      <mesh
        position={[0, BOARD_CENTER_Y + BOARD_HEIGHT / 2 - 0.025, 0]}
        castShadow
        material={materials.mutedBrass}
      >
        <boxGeometry args={[BOARD_WIDTH, 0.05, 0.1]} />
      </mesh>
      <mesh
        position={[0, BOARD_CENTER_Y - BOARD_HEIGHT / 2 + 0.025, 0]}
        castShadow
        material={materials.mutedBrass}
      >
        <boxGeometry args={[BOARD_WIDTH, 0.05, 0.1]} />
      </mesh>

      {/* Warm Top Downlight Strip */}
      <mesh position={[0, 2.66, 0.04]} material={materials.coveEmissive}>
        <boxGeometry args={[GLASS_WIDTH - 0.16, 0.018, 0.02]} />
      </mesh>

      {/* Obsidian Glass Backing Panel */}
      <mesh
        position={[0, BOARD_CENTER_Y, 0]}
        material={boardMaterials.obsidianGlass}
      >
        <boxGeometry args={[GLASS_WIDTH, GLASS_HEIGHT, 0.04]} />
      </mesh>

      {/* Diegetic Header */}
      <Text
        raycast={NOOP_RAYCAST}
        sdfGlyphSize={64}
        font="/fonts/jetbrains-mono-latin-400.woff"
        position={[0, 2.49, 0.032]}
        fontSize={0.072}
        color="#A68A64"
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.18}
      >
        MUSEUM DIRECTORY — SELECT WING
      </Text>
      <mesh position={[0, 2.38, 0.026]} material={materials.mutedBrass}>
        <boxGeometry args={[2.38, 0.008, 0.008]} />
      </mesh>

      {/* Schematic Floorplan Mini-Diagram */}
      <group name="directory-schematic">
        {/* Central Hub Box Outline */}
        <mesh position={[0, 2.115, 0.028]} material={materials.mutedBrass}>
          <boxGeometry args={[0.38, 0.006, 0.006]} />
        </mesh>
        <mesh position={[0, 2.045, 0.028]} material={materials.mutedBrass}>
          <boxGeometry args={[0.38, 0.006, 0.006]} />
        </mesh>
        <mesh position={[-0.19, 2.08, 0.028]} material={materials.mutedBrass}>
          <boxGeometry args={[0.006, 0.076, 0.006]} />
        </mesh>
        <mesh position={[0.19, 2.08, 0.028]} material={materials.mutedBrass}>
          <boxGeometry args={[0.006, 0.076, 0.006]} />
        </mesh>
        <Text
          raycast={NOOP_RAYCAST}
          sdfGlyphSize={64}
          font="/fonts/jetbrains-mono-latin-400.woff"
          position={[0, 2.08, 0.032]}
          fontSize={0.036}
          color="#F4F2EE"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.16}
        >
          HUB
        </Text>

        {/* Wing Schematic Nodes & Thin Brass Connectors */}
        {rooms.map((room, idx) => {
          const isHovered = hoveredRoomId === room.id;
          const nodeX =
            rooms.length === 1
              ? 0
              : -0.88 + (idx / (rooms.length - 1)) * 1.76;
          const nodeY = 2.25;
          const branchY = 2.16;
          const nodeMaterial = isHovered
            ? materials.coveEmissive
            : materials.mutedBrass;
          const lineMaterial = isHovered
            ? materials.mutedBrassHover
            : materials.mutedBrass;

          return (
            <group key={`schematic-node-${room.id}`}>
              {/* Horizontal Spine Segment from Hub Center X to Node X */}
              {Math.abs(nodeX) > 0.01 && (
                <mesh
                  position={[nodeX / 2, branchY, 0.028]}
                  material={lineMaterial}
                >
                  <boxGeometry args={[Math.abs(nodeX), 0.006, 0.006]} />
                </mesh>
              )}
              {/* Vertical Stem from Hub to Spine */}
              <mesh position={[0, 2.138, 0.028]} material={materials.mutedBrass}>
                <boxGeometry args={[0.006, 0.046, 0.006]} />
              </mesh>
              {/* Vertical Stem from Spine to Wing Node */}
              <mesh
                position={[nodeX, (branchY + nodeY) / 2, 0.028]}
                material={lineMaterial}
              >
                <boxGeometry args={[0.006, nodeY - branchY, 0.006]} />
              </mesh>
              {/* Wing Schematic Node Block */}
              <mesh position={[nodeX, nodeY, 0.029]} material={nodeMaterial}>
                <boxGeometry args={[0.14, 0.055, 0.01]} />
              </mesh>
              <Text
                raycast={NOOP_RAYCAST}
                sdfGlyphSize={64}
                font="/fonts/jetbrains-mono-latin-400.woff"
                position={[nodeX, nodeY + 0.055, 0.032]}
                fontSize={0.032}
                color={isHovered ? '#F4F2EE' : '#A68A64'}
                anchorX="center"
                anchorY="middle"
                letterSpacing={0.12}
              >
                {room.code}
              </Text>
            </group>
          );
        })}

        <mesh position={[0, 1.94, 0.026]} material={materials.mutedBrass}>
          <boxGeometry args={[2.38, 0.008, 0.008]} />
        </mesh>
      </group>

      {/* Dynamic Interactive Room List / Empty Museum State */}
      {isMuseumDataLoaded && rooms.length === 0 ? (
        <group name="directory-empty-state">
          <mesh
            raycast={NOOP_RAYCAST}
            position={[0, 1.6, 0.028]}
            material={materials.mutedBrass}
          >
            <boxGeometry args={[0.42, 0.008, 0.006]} />
          </mesh>
          <Text
            raycast={NOOP_RAYCAST}
            sdfGlyphSize={64}
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, curator !== null ? 1.47 : 1.45, 0.032]}
            fontSize={0.082}
            color="#F4F2EE"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.18}
          >
            CURATION IN PROGRESS
          </Text>
          <Text
            raycast={NOOP_RAYCAST}
            sdfGlyphSize={64}
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, curator !== null ? 1.33 : 1.3, 0.032]}
            fontSize={0.048}
            color="#A68A64"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.16}
          >
            NO EXHIBITION WINGS OPEN YET
          </Text>
          {curator !== null ? (
            <Text
              raycast={NOOP_RAYCAST}
              sdfGlyphSize={64}
              font="/fonts/jetbrains-mono-latin-400.woff"
              position={[0, 1.15, 0.032]}
              fontSize={0.038}
              color="#C8A97E"
              anchorX="center"
              anchorY="middle"
              letterSpacing={0.14}
              maxWidth={2.05}
              textAlign="center"
            >
              OPEN CURATOR STUDIO TO CREATE YOUR FIRST WING
            </Text>
          ) : null}
        </group>
      ) : null}

      {rooms.map((room, idx) => {
        const isHovered = hoveredRoomId === room.id;
        const rowCenterY = rowsTopY - rowHeight / 2 - idx * rowStep;
        const slotCount = String(room.exhibits.length).padStart(2, '0');

        return (
          <group
            key={`directory-entry-${room.id}`}
            position={[0, rowCenterY, 0]}
          >
            {/* Interactive Hit Target */}
            <mesh
              name={`directory-row-${room.id}`}
              position={[0, 0, 0.028]}
              raycast={isZoneActive ? THREE.Mesh.prototype.raycast : NOOP_RAYCAST}
              material={boardMaterials.hitPlane}
              onPointerDown={handleRowPointerDown}
              onClick={(e) => handleRowClick(e, room.id)}
              onPointerOver={(e) => {
                if (!isZoneActive) return;
                e.stopPropagation();
                setHoveredRoomId(room.id);
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                setHoveredRoomId((prev) => (prev === room.id ? null : prev));
              }}
            >
              <planeGeometry args={[ROW_HIT_WIDTH, rowHeight - 0.02]} />
            </mesh>

            {/* Hover Wash Overlay */}
            {isHovered && (
              <mesh
                raycast={NOOP_RAYCAST}
                position={[0, 0, 0.025]}
                material={boardMaterials.rowHoverFill}
              >
                <planeGeometry args={[ROW_HIT_WIDTH, rowHeight - 0.02]} />
              </mesh>
            )}

            {/* Left Muted Brass Accent Indicator */}
            <mesh
              raycast={NOOP_RAYCAST}
              position={[-1.16, 0, 0.03]}
              material={
                isHovered ? materials.coveEmissive : materials.mutedBrass
              }
            >
              <boxGeometry args={[0.018, rowHeight - 0.06, 0.008]} />
            </mesh>

            {/* Bottom Hairline Divider */}
            <mesh
              raycast={NOOP_RAYCAST}
              position={[0, -rowHeight / 2 + 0.008, 0.027]}
              material={
                isHovered ? materials.mutedBrassHover : materials.mutedBrass
              }
            >
              <boxGeometry args={[ROW_HIT_WIDTH, 0.005, 0.006]} />
            </mesh>

            {/* Left Column: Wing Code & Room Title */}
            <Text
              raycast={NOOP_RAYCAST}
              sdfGlyphSize={64}
              font="/fonts/jetbrains-mono-latin-400.woff"
              position={[-1.08, showLocationCaption ? 0.085 : 0.055, 0.032]}
              fontSize={0.044}
              color={isHovered ? '#F4F2EE' : '#A68A64'}
              anchorX="left"
              anchorY="middle"
              letterSpacing={0.14}
            >
              {room.code}
            </Text>
            <Text
              raycast={NOOP_RAYCAST}
              sdfGlyphSize={64}
              font="/fonts/jetbrains-mono-latin-400.woff"
              position={[-1.08, showLocationCaption ? -0.012 : -0.045, 0.032]}
              fontSize={0.062}
              color={isHovered ? '#FFFFFF' : '#E8E3DA'}
              anchorX="left"
              anchorY="middle"
              letterSpacing={0.08}
              maxWidth={1.5}
            >
              {room.title}
            </Text>
            {showLocationCaption && (
              <Text
                raycast={NOOP_RAYCAST}
                sdfGlyphSize={64}
                font="/fonts/jetbrains-mono-latin-400.woff"
                position={[-1.08, -0.095, 0.032]}
                fontSize={0.036}
                color={isHovered ? '#D8C7AE' : '#8A837A'}
                anchorX="left"
                anchorY="middle"
                letterSpacing={0.1}
                maxWidth={1.55}
              >
                {room.locationTag}
              </Text>
            )}

            {/* Right Column: Exhibit Count & Geometric Indicator */}
            <Text
              raycast={NOOP_RAYCAST}
              sdfGlyphSize={64}
              font="/fonts/jetbrains-mono-latin-400.woff"
              position={[1.04, 0, 0.032]}
              fontSize={0.046}
              color={isHovered ? '#F4F2EE' : '#A68A64'}
              anchorX="right"
              anchorY="middle"
              letterSpacing={0.12}
            >
              {`${slotCount} SLOTS`}
            </Text>
            <mesh
              raycast={NOOP_RAYCAST}
              position={[1.12, 0, 0.03]}
              material={
                isHovered ? materials.coveEmissive : materials.mutedBrass
              }
            >
              <boxGeometry args={[0.045, 0.045, 0.008]} />
            </mesh>
          </group>
        );
      })}

      {/* Architectural Footer Note */}
      <mesh position={[0, 0.88, 0.026]} material={materials.mutedBrass}>
        <boxGeometry args={[2.38, 0.008, 0.008]} />
      </mesh>
      <Text
        raycast={NOOP_RAYCAST}
        sdfGlyphSize={64}
        font="/fonts/jetbrains-mono-latin-400.woff"
        position={[0, 0.8, 0.032]}
        fontSize={0.056}
        color="#A68A64"
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.2}
      >
        UPPER LEVELS — EXPANSION READY
      </Text>
    </group>
  );
}
