'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { createFeatherVaneTexture } from '@/lib/bookPageTextures';
import { applyPhotorealisticPbrToMaterial } from '@/lib/pbrTextureRegistry';

interface QuillPen3DProps {
  visible: boolean;
  isCreateMode: boolean;
  createTargetPos: readonly [number, number, number] | null;
  onQuillClick: () => void;
}

export function QuillPen3D({
  visible,
  isCreateMode,
  createTargetPos,
  onQuillClick,
}: QuillPen3DProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const vaneTexture = useMemo(() => createFeatherVaneTexture(), []);

  const geometries = useMemo(() => {
    const shaftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.78, 0),
      new THREE.Vector3(0.01, -0.25, 0.02),
      new THREE.Vector3(0.03, 0.38, 0.04),
      new THREE.Vector3(0.07, 0.98, 0.02),
    ]);
    const shaft = new THREE.TubeGeometry(shaftCurve, 20, 0.018, 8, false);

    const ferrule = new THREE.CylinderGeometry(0.024, 0.02, 0.11, 14);
    const nib = new THREE.ConeGeometry(0.026, 0.19, 14);
    nib.scale(1, 1, 0.65);

    const vane = new THREE.PlaneGeometry(0.48, 1.48, 6, 16);
    const pos = vane.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const t = (vy + 0.74) / 1.48;
      const spineBendX = Math.pow(t, 1.8) * 0.06;
      const archZ = -Math.abs(vx) * 0.18 + Math.sin(t * Math.PI) * 0.04;
      pos.setX(i, vx + spineBendX);
      pos.setZ(i, archZ);
    }
    pos.needsUpdate = true;
    vane.computeVertexNormals();

    return { shaft, ferrule, nib, vane };
  }, []);

  const materials = useMemo(() => {
    const ownedTextures: THREE.Texture[] = [];
    const trackOwnedTexture = (texture: THREE.Texture) => {
      ownedTextures.push(texture);
    };

    const shaftMat = new THREE.MeshStandardMaterial({
      color: '#EAE0CF',
      roughness: 0.48,
      metalness: 0.06,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#A68A64',
      roughness: 0.3,
      metalness: 0.85,
    });
    applyPhotorealisticPbrToMaterial(brassMat, 'brass', {
      repeat: [1, 1],
      color: '#A68A64',
      roughness: 0.3,
      metalness: 0.85,
      envMapIntensity: 1.4,
      trackOwnedTexture,
    });
    const inkTipMat = new THREE.MeshStandardMaterial({
      color: '#1C1715',
      roughness: 0.25,
      metalness: 0.15,
    });
    const vaneMat = new THREE.MeshStandardMaterial({
      map: vaneTexture,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.04,
    });

    return { shaftMat, brassMat, inkTipMat, vaneMat, ownedTextures };
  }, [vaneTexture]);

  useEffect(() => {
    return () => {
      for (const tex of materials.ownedTextures) {
        tex.dispose();
      }
      vaneTexture.dispose();
      geometries.shaft.dispose();
      geometries.ferrule.dispose();
      geometries.nib.dispose();
      geometries.vane.dispose();
      materials.shaftMat.dispose();
      materials.brassMat.dispose();
      materials.inkTipMat.dispose();
      materials.vaneMat.dispose();
      document.body.style.cursor = 'auto';
    };
  }, [vaneTexture, geometries, materials]);

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const safeDelta = Math.min(delta, 0.1);
    const alpha = 1 - Math.exp(-8.5 * safeDelta);

    let targetX = 1.44;
    let targetY = 0.72;
    let targetZ = -0.26;
    let targetRotX = 0.08;
    let targetRotY = -0.14;
    let targetRotZ = -0.44;

    if (!visible) {
      targetY = 0.35;
      targetZ = -0.45;
    } else if (isCreateMode && createTargetPos) {
      targetX = createTargetPos[0] + 0.56;
      targetY = createTargetPos[1] + 0.36;
      targetZ = createTargetPos[2] + 0.24;
      targetRotX = -0.22;
      targetRotY = -0.18;
      targetRotZ = 0.36;
    } else if (hovered) {
      const sway = Math.sin(state.clock.elapsedTime * 4.2) * 0.035;
      targetX = 1.5;
      targetY = 0.88;
      targetZ = -0.22;
      targetRotZ = -0.48 + sway;
    }

    group.position.x = THREE.MathUtils.lerp(group.position.x, targetX, alpha);
    group.position.y = THREE.MathUtils.lerp(group.position.y, targetY, alpha);
    group.position.z = THREE.MathUtils.lerp(group.position.z, targetZ, alpha);
    group.rotation.x = THREE.MathUtils.lerp(group.rotation.x, targetRotX, alpha);
    group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, targetRotY, alpha);
    group.rotation.z = THREE.MathUtils.lerp(group.rotation.z, targetRotZ, alpha);
  });

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (!visible) return;
    onQuillClick();
  };

  return (
    <group
      ref={groupRef}
      visible={visible}
      position={[1.44, 0.72, -0.26]}
      rotation={[0.08, -0.14, -0.44]}
      onClick={handleClick}
      onPointerOver={(event) => {
        event.stopPropagation();
        if (!visible) return;
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={(event) => {
        event.stopPropagation();
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      <mesh
        geometry={geometries.vane}
        material={materials.vaneMat}
        position={[0.02, 0.38, 0.03]}
        castShadow
      />
      <mesh
        geometry={geometries.shaft}
        material={materials.shaftMat}
        castShadow
      />
      <mesh
        geometry={geometries.ferrule}
        material={materials.brassMat}
        position={[0, -0.82, 0]}
        castShadow
      />
      <mesh
        geometry={geometries.nib}
        material={materials.brassMat}
        position={[0, -0.96, 0]}
        rotation={[Math.PI, 0, 0]}
        castShadow
      />
      <mesh
        geometry={geometries.nib}
        material={materials.inkTipMat}
        position={[0, -1.045, 0]}
        rotation={[Math.PI, 0, 0]}
        scale={[0.32, 0.25, 0.32]}
      />
    </group>
  );
}
