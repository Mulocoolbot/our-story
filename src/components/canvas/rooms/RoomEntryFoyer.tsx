'use client';

import { useEffect, useMemo } from 'react';
import { Text, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { getRoomById } from '@/data/rooms.config';

export function RoomEntryFoyer() {
  const room = getRoomById('room-00-foyer');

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

  const {
    floorMaterial,
    wallMaterial,
    brassMaterial,
    skylightDiffuserMaterial,
    plaqueBackingMaterial,
    clonedTextures,
  } = useMemo(() => {
    const floorDiff = floorMaps.map.clone();
    floorDiff.colorSpace = THREE.SRGBColorSpace;
    const floorNor = floorMaps.normalMap.clone();
    const floorRough = floorMaps.roughnessMap.clone();

    [floorDiff, floorNor, floorRough].forEach((tex) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 3);
      tex.needsUpdate = true;
    });

    const wallDiff = wallMaps.map.clone();
    wallDiff.colorSpace = THREE.SRGBColorSpace;
    const wallNor = wallMaps.normalMap.clone();
    const wallRough = wallMaps.roughnessMap.clone();

    [wallDiff, wallNor, wallRough].forEach((tex) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 1);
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

    const brassMat = new THREE.MeshStandardMaterial({
      color: '#a68a64',
      roughness: 0.34,
      metalness: 0.8,
    });

    const skylightMat = new THREE.MeshStandardMaterial({
      color: '#fffcf5',
      emissive: '#fff8ea',
      emissiveIntensity: 1.65,
      roughness: 0.2,
      toneMapped: false,
    });

    const plaqueMat = new THREE.MeshStandardMaterial({
      color: '#efece6',
      roughness: 0.88,
      metalness: 0.03,
    });

    return {
      floorMaterial: floorMat,
      wallMaterial: wallMat,
      brassMaterial: brassMat,
      skylightDiffuserMaterial: skylightMat,
      plaqueBackingMaterial: plaqueMat,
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
      brassMaterial.dispose();
      skylightDiffuserMaterial.dispose();
      plaqueBackingMaterial.dispose();
      clonedTextures.forEach((tex) => tex.dispose());
    };
  }, [
    floorMaterial,
    wallMaterial,
    brassMaterial,
    skylightDiffuserMaterial,
    plaqueBackingMaterial,
    clonedTextures,
  ]);

  if (!room) return null;

  const [width, height, depth] = room.dimensions;
  const portalWidth = 3.6;
  const portalHeight = 3.25;
  const sideWallWidth = (width - portalWidth) / 2;

  return (
    <group name={room.id} position={room.origin}>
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

      {/* Recessed Architectural Skylight */}
      <group position={[0, height - 0.04, 0]}>
        <mesh material={brassMaterial}>
          <boxGeometry args={[4.4, 0.08, 3.6]} />
        </mesh>
        <mesh position={[0, -0.02, 0]} material={skylightDiffuserMaterial}>
          <boxGeometry args={[4.1, 0.06, 3.3]} />
        </mesh>
      </group>

      <pointLight
        position={[0, height - 0.4, 0]}
        intensity={2.1}
        distance={14}
        decay={1.8}
        color="#fff8eb"
        castShadow
        shadow-mapSize={[512, 512]}
      />

      {/* Side & Rear Walls */}
      <mesh
        rotation={[0, Math.PI / 2, 0]}
        position={[-width / 2, height / 2, 0]}
        receiveShadow
        material={wallMaterial}
      >
        <planeGeometry args={[depth, height]} />
      </mesh>

      <mesh
        rotation={[0, -Math.PI / 2, 0]}
        position={[width / 2, height / 2, 0]}
        receiveShadow
        material={wallMaterial}
      >
        <planeGeometry args={[depth, height]} />
      </mesh>

      <mesh position={[0, height / 2, depth / 2]} material={wallMaterial}>
        <planeGeometry args={[width, height]} />
      </mesh>

      {/* Dividing Portal Wall connecting Room 00 to Room 01 */}
      <group position={[0, 0, -depth / 2]}>
        <mesh
          position={[-(portalWidth / 2 + sideWallWidth / 2), height / 2, 0]}
          receiveShadow
          castShadow
          material={wallMaterial}
        >
          <boxGeometry args={[sideWallWidth, height, 0.42]} />
        </mesh>

        <mesh
          position={[portalWidth / 2 + sideWallWidth / 2, height / 2, 0]}
          receiveShadow
          castShadow
          material={wallMaterial}
        >
          <boxGeometry args={[sideWallWidth, height, 0.42]} />
        </mesh>

        <mesh
          position={[0, portalHeight + (height - portalHeight) / 2, 0]}
          receiveShadow
          castShadow
          material={wallMaterial}
        >
          <boxGeometry args={[portalWidth, height - portalHeight, 0.42]} />
        </mesh>

        {/* Muted Brass Threshold Archway */}
        <mesh position={[-portalWidth / 2, portalHeight / 2, 0]} material={brassMaterial}>
          <boxGeometry args={[0.07, portalHeight, 0.48]} />
        </mesh>
        <mesh position={[portalWidth / 2, portalHeight / 2, 0]} material={brassMaterial}>
          <boxGeometry args={[0.07, portalHeight, 0.48]} />
        </mesh>
        <mesh position={[0, portalHeight, 0]} material={brassMaterial}>
          <boxGeometry args={[portalWidth + 0.07, 0.07, 0.48]} />
        </mesh>

        {/* Minimalist Architectural Wall Plaque */}
        <group position={[0, 3.88, 0.23]}>
          <mesh material={plaqueBackingMaterial}>
            <boxGeometry args={[3.4, 0.62, 0.03]} />
          </mesh>
          <mesh position={[0, -0.31, 0.015]} material={brassMaterial}>
            <boxGeometry args={[3.4, 0.016, 0.01]} />
          </mesh>
          <Text
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, 0.09, 0.024]}
            fontSize={0.145}
            color="#1A1A1A"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.14}
          >
            OUR STORY — ARCHIVE 00
          </Text>
          <Text
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, -0.13, 0.024]}
            fontSize={0.07}
            color="#6E675E"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.12}
          >
            CURATED SPATIAL EXHIBITION / SANDBOX BUILD
          </Text>
        </group>
      </group>
    </group>
  );
}
