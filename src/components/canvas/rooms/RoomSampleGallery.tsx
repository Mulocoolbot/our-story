'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Text, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { ExhibitSlot, getRoomById } from '@/data/rooms.config';
import { audioManager } from '@/lib/audioManager';
import { useMuseumStore } from '@/store/useMuseumStore';

interface ExhibitSlotProps {
  exhibit: ExhibitSlot;
  isInspected: boolean;
  onSelect: (id: string) => void;
}

const NOOP_RAYCAST = () => null;

function WallExhibitSlot({
  exhibit,
  isInspected,
  onSelect,
}: ExhibitSlotProps) {
  const [hovered, setHovered] = useState(false);
  const [frameW, frameH] = exhibit.frameDimensions;
  const active = isInspected || hovered;

  const frameMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: active ? '#a68a64' : '#262421',
        roughness: active ? 0.28 : 0.45,
        metalness: 0.72,
      }),
    [active]
  );

  const canvasBackingMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: hovered ? '#f6f3ed' : '#eae5dc',
        roughness: 0.9,
        metalness: 0.02,
      }),
    [hovered]
  );

  useEffect(() => {
    return () => {
      frameMaterial.dispose();
      canvasBackingMaterial.dispose();
    };
  }, [frameMaterial, canvasBackingMaterial]);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  return (
    <group
      name={exhibit.id}
      position={exhibit.position}
      rotation={exhibit.rotation}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(exhibit.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh castShadow material={frameMaterial}>
        <boxGeometry args={[frameW + 0.14, frameH + 0.14, 0.06]} />
      </mesh>

      <mesh position={[0, 0, 0.036]} material={canvasBackingMaterial}>
        <planeGeometry args={[frameW, frameH]} />
      </mesh>

      <Text
        raycast={NOOP_RAYCAST}
        font="/fonts/jetbrains-mono-latin-400.woff"
        position={[0, 0.08, 0.044]}
        fontSize={0.072}
        color="#1A1A1A"
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.08}
        maxWidth={frameW - 0.24}
        textAlign="center"
      >
        {exhibit.label}
      </Text>

      <Text
        raycast={NOOP_RAYCAST}
        font="/fonts/jetbrains-mono-latin-400.woff"
        position={[0, -0.18, 0.044]}
        fontSize={0.048}
        color="#7A7063"
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.06}
      >
        {exhibit.plaque.catalogueNumber}
      </Text>

      <pointLight
        position={[0, 1.35, 0.85]}
        intensity={active ? 2.2 : 1.0}
        distance={4.5}
        decay={2}
        color={active ? '#ffe7c2' : '#fff8ee'}
      />
    </group>
  );
}

function GlassPedestalSlot({
  exhibit,
  isInspected,
  onSelect,
}: ExhibitSlotProps) {
  const [hovered, setHovered] = useState(false);
  const [width, height] = exhibit.frameDimensions;
  const active = isInspected || hovered;

  const plinthMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#e8e3da',
        roughness: 0.82,
        metalness: 0.04,
      }),
    []
  );

  const brassTrimMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: active ? '#b99b72' : '#a68a64',
        roughness: 0.3,
        metalness: 0.82,
      }),
    [active]
  );

  const glassMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: active ? 0.34 : 0.24,
        roughness: 0.08,
        metalness: 0.05,
        reflectivity: 0.9,
        depthWrite: false,
      }),
    [active]
  );

  useEffect(() => {
    return () => {
      plinthMaterial.dispose();
      brassTrimMaterial.dispose();
      glassMaterial.dispose();
    };
  }, [plinthMaterial, brassTrimMaterial, glassMaterial]);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  const plinthHeight = 1.02;
  const vitrineHeight = height - plinthHeight + 0.32;

  return (
    <group
      name={exhibit.id}
      position={exhibit.position}
      rotation={exhibit.rotation}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(exhibit.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {/* Stone Plinth Base */}
      <mesh
        position={[0, plinthHeight / 2, 0]}
        castShadow
        receiveShadow
        material={plinthMaterial}
      >
        <boxGeometry args={[width, plinthHeight, width]} />
      </mesh>

      {/* Muted Brass Collar */}
      <mesh
        position={[0, plinthHeight + 0.02, 0]}
        material={brassTrimMaterial}
      >
        <boxGeometry args={[width + 0.04, 0.04, width + 0.04]} />
      </mesh>

      {/* Glass Vitrine Case */}
      <mesh
        position={[0, plinthHeight + 0.04 + vitrineHeight / 2, 0]}
        material={glassMaterial}
      >
        <boxGeometry args={[width - 0.04, vitrineHeight, width - 0.04]} />
      </mesh>

      {/* Architectural Slot Label on Vitrine Front */}
      <Text
        raycast={NOOP_RAYCAST}
        font="/fonts/jetbrains-mono-latin-400.woff"
        position={[0, plinthHeight + 0.04 + vitrineHeight / 2, width / 2 + 0.01]}
        fontSize={0.052}
        color="#1A1A1A"
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.07}
        maxWidth={width - 0.14}
        textAlign="center"
      >
        {exhibit.label}
      </Text>

      <Text
        raycast={NOOP_RAYCAST}
        font="/fonts/jetbrains-mono-latin-400.woff"
        position={[0, plinthHeight - 0.14, width / 2 + 0.01]}
        fontSize={0.04}
        color="#6E675E"
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.08}
      >
        {exhibit.plaque.catalogueNumber}
      </Text>

      <pointLight
        position={[0, plinthHeight + vitrineHeight + 1.2, 0.4]}
        intensity={active ? 2.4 : 1.1}
        distance={5}
        decay={2}
        color={active ? '#ffe7c2' : '#fff7eb'}
      />
    </group>
  );
}

interface WishlistPortalProps {
  onEnterWishlist: () => void;
}

function WishlistPortal({ onEnterWishlist }: WishlistPortalProps) {
  const [hovered, setHovered] = useState(false);

  const brassMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: hovered ? '#bfa177' : '#a68a64',
        roughness: 0.32,
        metalness: 0.82,
      }),
    [hovered]
  );

  const portalRecessMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: hovered ? '#e6e0d4' : '#ded8cc',
        roughness: 0.85,
        metalness: 0.04,
      }),
    [hovered]
  );

  useEffect(() => {
    return () => {
      brassMaterial.dispose();
      portalRecessMaterial.dispose();
    };
  }, [brassMaterial, portalRecessMaterial]);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  const portalW = 2.8;
  const portalH = 3.2;

  return (
    <group
      name="wishlist-portal"
      position={[0, 0, -22.9]}
      onClick={(e) => {
        e.stopPropagation();
        onEnterWishlist();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh position={[0, portalH / 2, 0.02]} material={portalRecessMaterial}>
        <boxGeometry args={[portalW, portalH, 0.05]} />
      </mesh>

      <mesh position={[-portalW / 2, portalH / 2, 0.04]} material={brassMaterial}>
        <boxGeometry args={[0.08, portalH, 0.1]} />
      </mesh>
      <mesh position={[portalW / 2, portalH / 2, 0.04]} material={brassMaterial}>
        <boxGeometry args={[0.08, portalH, 0.1]} />
      </mesh>
      <mesh position={[0, portalH, 0.04]} material={brassMaterial}>
        <boxGeometry args={[portalW + 0.08, 0.08, 0.1]} />
      </mesh>

      <Text
        raycast={NOOP_RAYCAST}
        font="/fonts/jetbrains-mono-latin-400.woff"
        position={[0, 1.85, 0.07]}
        fontSize={0.125}
        color="#1A1A1A"
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.12}
        maxWidth={portalW - 0.4}
        textAlign="center"
      >
        NEXT PAVILION: WISHLIST
      </Text>

      <Text
        raycast={NOOP_RAYCAST}
        font="/fonts/jetbrains-mono-latin-400.woff"
        position={[0, 1.5, 0.07]}
        fontSize={0.062}
        color="#6E675E"
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.14}
      >
        ENTER CURATED ARCHIVE
      </Text>

      <pointLight
        position={[0, 3.6, 1.2]}
        intensity={hovered ? 2.2 : 1.15}
        distance={6}
        decay={2}
        color={hovered ? '#ffe8c6' : '#fff8ec'}
      />
    </group>
  );
}

export function RoomSampleGallery() {
  const router = useRouter();
  const room = getRoomById('room-01-gallery');
  const inspectedExhibitId = useMuseumStore(
    (state) => state.inspectedExhibitId
  );
  const setInspectedExhibitId = useMuseumStore(
    (state) => state.setInspectedExhibitId
  );

  const floorMaps = useTexture({
    map: '/textures/floor-stone/marble_01_diff_1k.jpg',
    normalMap: '/textures/floor-stone/marble_01_nor_gl_1k.jpg',
    roughnessMap: '/textures/floor-stone/marble_01_rough_1k.jpg',
  });

  const wallMaps = useTexture({
    map: '/textures/wall-plaster/painted_plaster_wall_diff_1k.jpg',
    normalMap: '/textures/wall-plaster/painted_plaster_wall_nor_gl_1k.jpg',
    roughnessMap: '/textures/wall-plaster/painted_plaster_wall_rough_1k.jpg',
  });

  const { floorMaterial, wallMaterial, skylightStripMaterial, clonedTextures } =
    useMemo(() => {
      const floorDiff = floorMaps.map.clone();
      floorDiff.colorSpace = THREE.SRGBColorSpace;
      const floorNor = floorMaps.normalMap.clone();
      const floorRough = floorMaps.roughnessMap.clone();

      [floorDiff, floorNor, floorRough].forEach((tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(4, 6);
        tex.needsUpdate = true;
      });

      const wallDiff = wallMaps.map.clone();
      wallDiff.colorSpace = THREE.SRGBColorSpace;
      const wallNor = wallMaps.normalMap.clone();
      const wallRough = wallMaps.roughnessMap.clone();

      [wallDiff, wallNor, wallRough].forEach((tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(4, 1);
        tex.needsUpdate = true;
      });

      const floorMat = new THREE.MeshStandardMaterial({
        map: floorDiff,
        normalMap: floorNor,
        roughnessMap: floorRough,
        color: '#f4f2ee',
        roughness: 0.72,
        metalness: 0.04,
      });

      const wallMat = new THREE.MeshStandardMaterial({
        map: wallDiff,
        normalMap: wallNor,
        roughnessMap: wallRough,
        color: '#f4f2ee',
        roughness: 0.92,
        metalness: 0.02,
      });

      const stripMat = new THREE.MeshStandardMaterial({
        color: '#fffcf5',
        emissive: '#fff8ea',
        emissiveIntensity: 1.4,
        roughness: 0.25,
        toneMapped: false,
      });

      return {
        floorMaterial: floorMat,
        wallMaterial: wallMat,
        skylightStripMaterial: stripMat,
        clonedTextures: [
          floorDiff,
          floorNor,
          floorRough,
          wallDiff,
          wallNor,
          wallRough,
        ],
      };
    }, [floorMaps, wallMaps]);

  useEffect(() => {
    return () => {
      floorMaterial.dispose();
      wallMaterial.dispose();
      skylightStripMaterial.dispose();
      clonedTextures.forEach((tex) => tex.dispose());
    };
  }, [floorMaterial, wallMaterial, skylightStripMaterial, clonedTextures]);

  if (!room) return null;

  const [width, height, depth] = room.dimensions;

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
        {/* Floor */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0, 0]}
          receiveShadow
          material={floorMaterial}
        >
          <planeGeometry args={[width, depth]} />
        </mesh>

        {/* Ceiling */}
        <mesh
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, height, 0]}
          material={wallMaterial}
        >
          <planeGeometry args={[width, depth]} />
        </mesh>

        {/* Architectural Ceiling Light Strips */}
        <mesh position={[0, height - 0.03, 2]} material={skylightStripMaterial}>
          <boxGeometry args={[1.4, 0.04, 4.2]} />
        </mesh>
        <mesh position={[0, height - 0.03, -4.5]} material={skylightStripMaterial}>
          <boxGeometry args={[1.4, 0.04, 4.2]} />
        </mesh>

        {/* West Wall */}
        <mesh
          rotation={[0, Math.PI / 2, 0]}
          position={[-width / 2, height / 2, 0]}
          receiveShadow
          material={wallMaterial}
        >
          <planeGeometry args={[depth, height]} />
        </mesh>

        {/* East Wall */}
        <mesh
          rotation={[0, -Math.PI / 2, 0]}
          position={[width / 2, height / 2, 0]}
          receiveShadow
          material={wallMaterial}
        >
          <planeGeometry args={[depth, height]} />
        </mesh>

        {/* Far Back Wall */}
        <mesh
          position={[0, height / 2, -depth / 2]}
          receiveShadow
          material={wallMaterial}
        >
          <planeGeometry args={[width, height]} />
        </mesh>

        <pointLight
          position={[0, 4.1, 2]}
          intensity={1.35}
          distance={18}
          decay={2}
          color="#fff7ec"
        />
        <pointLight
          position={[0, 4.1, -4.5]}
          intensity={1.4}
          distance={18}
          decay={2}
          color="#fff7ec"
        />
      </group>

      {room.exhibits.map((exhibit) =>
        exhibit.type === 'pedestal-artifact' ? (
          <GlassPedestalSlot
            key={exhibit.id}
            exhibit={exhibit}
            isInspected={inspectedExhibitId === exhibit.id}
            onSelect={handleSelectExhibit}
          />
        ) : (
          <WallExhibitSlot
            key={exhibit.id}
            exhibit={exhibit}
            isInspected={inspectedExhibitId === exhibit.id}
            onSelect={handleSelectExhibit}
          />
        )
      )}

      <WishlistPortal onEnterWishlist={handleEnterWishlist} />
    </group>
  );
}
