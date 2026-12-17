'use client';

import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createLeatherPbrTextures,
  createPageEdgeTexture,
} from '@/lib/bookPageTextures';

export const BOOK_PAGE_W = 1.8;
export const BOOK_PAGE_H = 2.4;
export const BOOK_COVER_W = 1.9;
export const BOOK_COVER_H = 2.52;
export const BOOK_COVER_T = 0.055;
export const BOOK_BLOCK_T = 0.13;

export interface PageFlipRuntimeState {
  active: boolean;
  direction: 'next' | 'prev';
  progress: number;
}

interface BookMesh3DProps {
  frontCoverTexture: THREE.CanvasTexture;
  leftPageTexture: THREE.CanvasTexture;
  rightPageTexture: THREE.CanvasTexture;
  turnFrontTexture: THREE.CanvasTexture;
  turnBackTexture: THREE.CanvasTexture;
  coverAngleRef: MutableRefObject<number>;
  flipStateRef: MutableRefObject<PageFlipRuntimeState>;
  isCoverOpen: boolean;
  onCoverClick: () => void;
  onLeftPageClick: (u: number, v: number) => void;
  onRightPageClick: (u: number, v: number) => void;
  onPageHover: (side: 'left' | 'right' | null) => void;
}

const SHEET_SEGS_X = 24;
const SHEET_SEGS_Y = 4;

function deformTurningSheetGeometry(
  geometry: THREE.BufferGeometry,
  basePositions: Float32Array,
  progress: number
) {
  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const p = THREE.MathUtils.clamp(progress, 0, 1);
  const curlAmp = Math.sin(p * Math.PI) * 0.36;

  for (let i = 0; i < posAttr.count; i++) {
    const idx = i * 3;
    const bx = basePositions[idx];
    const by = basePositions[idx + 1];
    const u = bx / BOOK_PAGE_W;
    const vNorm = by / (BOOK_PAGE_H / 2);
    const bell = Math.sin(u * Math.PI) * curlAmp;
    const cornerLift =
      Math.pow(u, 1.8) * vNorm * Math.sin(p * Math.PI) * 0.045;
    posAttr.setXYZ(i, bx, by, bell + cornerLift);
  }
  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
}

export function BookMesh3D({
  frontCoverTexture,
  leftPageTexture,
  rightPageTexture,
  turnFrontTexture,
  turnBackTexture,
  coverAngleRef,
  flipStateRef,
  isCoverOpen,
  onCoverClick,
  onLeftPageClick,
  onRightPageClick,
  onPageHover,
}: BookMesh3DProps) {
  const frontHingeRef = useRef<THREE.Group>(null);
  const turningHingeRef = useRef<THREE.Group>(null);
  const turningFrontMeshRef = useRef<THREE.Mesh>(null);

  const leatherPbr = useMemo(() => createLeatherPbrTextures(), []);
  const pageEdgeTex = useMemo(() => createPageEdgeTexture(), []);

  const geometries = useMemo(() => {
    const coverBoard = new THREE.BoxGeometry(
      BOOK_COVER_W,
      BOOK_COVER_H,
      BOOK_COVER_T
    );
    const pageBlock = new THREE.BoxGeometry(
      BOOK_PAGE_W,
      BOOK_PAGE_H,
      BOOK_BLOCK_T
    );
    const pageFace = new THREE.PlaneGeometry(BOOK_PAGE_W, BOOK_PAGE_H);
    const coverFace = new THREE.PlaneGeometry(BOOK_COVER_W, BOOK_COVER_H);
    const spine = new THREE.CylinderGeometry(
      BOOK_BLOCK_T + BOOK_COVER_T * 0.7,
      BOOK_BLOCK_T + BOOK_COVER_T * 0.7,
      BOOK_COVER_H,
      18,
      1,
      false,
      Math.PI * 0.5,
      Math.PI
    );
    const spineRib = new THREE.TorusGeometry(
      BOOK_BLOCK_T + BOOK_COVER_T * 0.72,
      0.011,
      8,
      18,
      Math.PI
    );
    const cornerCap = new THREE.BoxGeometry(0.14, 0.14, BOOK_COVER_T + 0.012);

    const turningSheet = new THREE.PlaneGeometry(
      BOOK_PAGE_W,
      BOOK_PAGE_H,
      SHEET_SEGS_X,
      SHEET_SEGS_Y
    );
    turningSheet.translate(BOOK_PAGE_W / 2, 0, 0);
    const basePositions = new Float32Array(
      (turningSheet.attributes.position as THREE.BufferAttribute).array
    );

    return {
      coverBoard,
      pageBlock,
      pageFace,
      coverFace,
      spine,
      spineRib,
      cornerCap,
      turningSheet,
      basePositions,
    };
  }, []);

  const sharedMaterials = useMemo(() => {
    const leatherMat = new THREE.MeshStandardMaterial({
      color: '#231813',
      roughness: 0.72,
      metalness: 0.06,
      roughnessMap: leatherPbr.roughnessMap,
      bumpMap: leatherPbr.bumpMap,
      bumpScale: 0.018,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#A68A64',
      roughness: 0.28,
      metalness: 0.86,
    });
    const pageEdgeMat = new THREE.MeshStandardMaterial({
      map: pageEdgeTex,
      roughness: 0.9,
      metalness: 0.02,
    });

    return {
      leatherMat,
      brassMat,
      pageEdgeMat,
    };
  }, [leatherPbr, pageEdgeTex]);

  useEffect(() => {
    return () => {
      leatherPbr.dispose();
      pageEdgeTex.dispose();
      geometries.coverBoard.dispose();
      geometries.pageBlock.dispose();
      geometries.pageFace.dispose();
      geometries.coverFace.dispose();
      geometries.spine.dispose();
      geometries.spineRib.dispose();
      geometries.cornerCap.dispose();
      geometries.turningSheet.dispose();
      sharedMaterials.leatherMat.dispose();
      sharedMaterials.brassMat.dispose();
      sharedMaterials.pageEdgeMat.dispose();
    };
  }, [leatherPbr, pageEdgeTex, geometries, sharedMaterials]);

  useFrame(() => {
    if (frontHingeRef.current) {
      frontHingeRef.current.rotation.y = coverAngleRef.current;
    }

    const flip = flipStateRef.current;
    const hinge = turningHingeRef.current;
    const frontMesh = turningFrontMeshRef.current;
    if (!hinge || !frontMesh) return;

    if (!flip.active) {
      hinge.visible = false;
      return;
    }

    hinge.visible = true;
    const p = THREE.MathUtils.clamp(flip.progress, 0, 1);
    hinge.rotation.y = -p * Math.PI * 0.96;
    deformTurningSheetGeometry(
      frontMesh.geometry,
      geometries.basePositions,
      p
    );
  });

  const handleRightClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (!isCoverOpen || !event.uv) return;
    onRightPageClick(event.uv.x, event.uv.y);
  };

  const handleLeftClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (!isCoverOpen || !event.uv) return;
    onLeftPageClick(event.uv.x, event.uv.y);
  };

  const spineRibOffsets = [-0.88, -0.3, 0.3, 0.88];

  return (
    <group name="wishlist-book-root">
      {/* 3D Rounded Leather Spine at x = 0 */}
      <mesh
        geometry={geometries.spine}
        material={sharedMaterials.leatherMat}
        position={[0, 0, 0]}
        rotation={[0, -Math.PI * 0.5, 0]}
        castShadow
        receiveShadow
      />
      {spineRibOffsets.map((yPos) => (
        <mesh
          key={yPos}
          geometry={geometries.spineRib}
          material={sharedMaterials.leatherMat}
          position={[0, yPos, 0]}
          rotation={[Math.PI * 0.5, 0, Math.PI * 0.5]}
          castShadow
        />
      ))}

      {/* Back Hardcover Board + Right Stacked Paper Block */}
      <group position={[0, 0, -BOOK_BLOCK_T * 0.5]}>
        <mesh
          geometry={geometries.coverBoard}
          material={sharedMaterials.leatherMat}
          position={[BOOK_COVER_W / 2, 0, -BOOK_COVER_T / 2]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={geometries.cornerCap}
          material={sharedMaterials.brassMat}
          position={[
            BOOK_COVER_W - 0.065,
            BOOK_COVER_H / 2 - 0.065,
            -BOOK_COVER_T / 2,
          ]}
        />
        <mesh
          geometry={geometries.cornerCap}
          material={sharedMaterials.brassMat}
          position={[
            BOOK_COVER_W - 0.065,
            -BOOK_COVER_H / 2 + 0.065,
            -BOOK_COVER_T / 2,
          ]}
        />

        <mesh
          geometry={geometries.pageBlock}
          material={sharedMaterials.pageEdgeMat}
          position={[BOOK_PAGE_W / 2 + 0.02, 0, BOOK_BLOCK_T / 2]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={geometries.pageFace}
          position={[BOOK_PAGE_W / 2 + 0.02, 0, BOOK_BLOCK_T + 0.003]}
          receiveShadow
          onClick={handleRightClick}
          onPointerMove={(event) => {
            event.stopPropagation();
            if (isCoverOpen) onPageHover('right');
          }}
          onPointerOut={(event) => {
            event.stopPropagation();
            onPageHover(null);
          }}
        >
          <meshStandardMaterial
            map={rightPageTexture}
            roughness={0.88}
            metalness={0.02}
          />
        </mesh>
      </group>

      {/* Subdivided Turning Sheet Mesh (Deforms in 3D during page flip) */}
      <group
        ref={turningHingeRef}
        visible={false}
        position={[0.02, 0, BOOK_BLOCK_T * 0.5 + 0.012]}
      >
        <mesh
          ref={turningFrontMeshRef}
          geometry={geometries.turningSheet}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            map={turnFrontTexture}
            roughness={0.88}
            metalness={0.02}
            side={THREE.FrontSide}
          />
        </mesh>
        <mesh
          geometry={geometries.turningSheet}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            map={turnBackTexture}
            roughness={0.88}
            metalness={0.02}
            side={THREE.BackSide}
          />
        </mesh>
      </group>

      {/* Front Cover Hinge + Left Page Block (Rotates 0 -> -0.96*PI around Spine) */}
      <group ref={frontHingeRef} position={[0, 0, BOOK_BLOCK_T * 0.5]}>
        <mesh
          geometry={geometries.coverBoard}
          material={sharedMaterials.leatherMat}
          position={[BOOK_COVER_W / 2, 0, BOOK_BLOCK_T + BOOK_COVER_T / 2]}
          castShadow
          receiveShadow
          onClick={(event) => {
            event.stopPropagation();
            if (!isCoverOpen) onCoverClick();
          }}
        />

        <mesh
          geometry={geometries.coverFace}
          position={[
            BOOK_COVER_W / 2,
            0,
            BOOK_BLOCK_T + BOOK_COVER_T + 0.003,
          ]}
          castShadow
          onClick={(event) => {
            event.stopPropagation();
            if (!isCoverOpen) onCoverClick();
          }}
          onPointerOver={(event) => {
            event.stopPropagation();
            if (!isCoverOpen) document.body.style.cursor = 'pointer';
          }}
          onPointerOut={(event) => {
            event.stopPropagation();
            if (!isCoverOpen) document.body.style.cursor = 'auto';
          }}
        >
          <meshStandardMaterial
            map={frontCoverTexture}
            roughness={0.66}
            metalness={0.1}
            roughnessMap={leatherPbr.roughnessMap}
            bumpMap={leatherPbr.bumpMap}
            bumpScale={0.014}
          />
        </mesh>

        <mesh
          geometry={geometries.cornerCap}
          material={sharedMaterials.brassMat}
          position={[
            BOOK_COVER_W - 0.065,
            BOOK_COVER_H / 2 - 0.065,
            BOOK_BLOCK_T + BOOK_COVER_T / 2,
          ]}
        />
        <mesh
          geometry={geometries.cornerCap}
          material={sharedMaterials.brassMat}
          position={[
            BOOK_COVER_W - 0.065,
            -BOOK_COVER_H / 2 + 0.065,
            BOOK_BLOCK_T + BOOK_COVER_T / 2,
          ]}
        />

        <mesh
          geometry={geometries.pageBlock}
          material={sharedMaterials.pageEdgeMat}
          position={[BOOK_PAGE_W / 2 + 0.02, 0, BOOK_BLOCK_T * 0.5]}
          castShadow
          receiveShadow
        />

        <mesh
          geometry={geometries.pageFace}
          position={[BOOK_PAGE_W / 2 + 0.02, 0, -0.003]}
          rotation={[0, Math.PI, 0]}
          receiveShadow
          onClick={handleLeftClick}
          onPointerMove={(event) => {
            event.stopPropagation();
            if (isCoverOpen) onPageHover('left');
          }}
          onPointerOut={(event) => {
            event.stopPropagation();
            onPageHover(null);
          }}
        >
          <meshStandardMaterial
            map={leftPageTexture}
            roughness={0.88}
            metalness={0.02}
          />
        </mesh>
      </group>
    </group>
  );
}
