'use client';

import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { BookPageModel } from '@/lib/bookPagination';
import {
  createLeatherPbrTextures,
  createPageEdgeTexture,
} from '@/lib/bookPageTextures';

export const BOOK_PAGE_W = 1.8;
export const BOOK_PAGE_H = 2.4;
export const BOOK_COVER_W = 1.9;
export const BOOK_COVER_H = 2.52;
export const BOOK_COVER_T = 0.024;
export const BOOK_BLOCK_T = 0.13;
export const LEAF_Z_STEP = 0.008;
export const COVER_EXTRA_GAP = 0.018;

export interface BookLeafRenderItem {
  leafIndex: number;
  frontPage: BookPageModel;
  backPage: BookPageModel;
  frontTexture: THREE.CanvasTexture;
  backTexture: THREE.CanvasTexture;
  isFrontCover: boolean;
  isBackCover: boolean;
}

export interface BookMesh3DProps {
  leaves: readonly BookLeafRenderItem[];
  settledLeafIndex: number | null;
  bookTurnProgressRef: MutableRefObject<number>;
  onLeafFaceClick: (
    leafIndex: number,
    face: 'front' | 'back',
    u: number,
    v: number
  ) => void;
  onLeafFaceHover: (
    leafIndex: number,
    face: 'front' | 'back',
    u: number,
    v: number
  ) => void;
  onLeafFaceOut: () => void;
}

const NOOP_RAYCAST = () => null;
const SHEET_SEGS_X = 24;
const SHEET_SEGS_Y = 4;
const SPINE_RIB_OFFSETS = [-0.88, -0.3, 0.3, 0.88] as const;

export function computeBookCenterX(progress: number, totalLeaves: number): number {
  if (totalLeaves <= 0) return 0;
  const frontClosedT = 1 - THREE.MathUtils.clamp(progress, 0, 1);
  const backClosedT = THREE.MathUtils.clamp(progress - (totalLeaves - 1), 0, 1);
  return (backClosedT - frontClosedT) * (BOOK_COVER_W * 0.5);
}

function computeLeafTransform(
  leafIndex: number,
  totalLeaves: number,
  progress: number
): { localFlip: number; rotationY: number; leafZ: number } {
  const localFlip = THREE.MathUtils.clamp(progress - leafIndex, 0, 1);
  const rotationY = -localFlip * Math.PI * 0.985;

  const isFront = leafIndex === 0;
  const isBack = leafIndex === totalLeaves - 1;
  const zRight =
    (totalLeaves - 1 - leafIndex) * LEAF_Z_STEP +
    (isFront ? COVER_EXTRA_GAP : 0) -
    (isBack ? COVER_EXTRA_GAP : 0);
  const zLeft =
    leafIndex * LEAF_Z_STEP +
    (isBack ? COVER_EXTRA_GAP : 0) -
    (isFront ? COVER_EXTRA_GAP : 0);

  const arcPeak = Math.max(0.032, totalLeaves * LEAF_Z_STEP * 0.65) + 0.024;
  const turnArcLift = Math.sin(localFlip * Math.PI) * arcPeak;
  const leafZ = THREE.MathUtils.lerp(zRight, zLeft, localFlip) + turnArcLift;

  return { localFlip, rotationY, leafZ };
}

function deformSheetGeometry(
  geometry: THREE.BufferGeometry,
  basePositions: Float32Array,
  localFlip: number
): void {
  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const p = THREE.MathUtils.clamp(localFlip, 0, 1);
  const sinFlip = Math.sin(p * Math.PI);
  const curlAmp = sinFlip * 0.34;

  for (let i = 0; i < posAttr.count; i++) {
    const idx = i * 3;
    const bx = basePositions[idx];
    const by = basePositions[idx + 1];
    const u = bx / BOOK_PAGE_W;
    const vNorm = by / (BOOK_PAGE_H * 0.5);
    const bell = Math.sin(u * Math.PI) * curlAmp;
    const cornerLift = Math.pow(u, 1.8) * vNorm * sinFlip * 0.04;
    posAttr.setXYZ(i, bx, by, bell + cornerLift);
  }

  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
}

function restoreFlatSheetGeometry(
  geometry: THREE.BufferGeometry,
  basePositions: Float32Array
): void {
  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  (posAttr.array as Float32Array).set(basePositions);
  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
}

interface CoverLeafMeshProps {
  leaf: BookLeafRenderItem;
  totalLeaves: number;
  settledLeafIndex: number | null;
  bookTurnProgressRef: MutableRefObject<number>;
  coverBoardGeo: THREE.BoxGeometry;
  coverFaceGeo: THREE.PlaneGeometry;
  cornerCapGeo: THREE.BoxGeometry;
  leatherMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  onLeafFaceClick: BookMesh3DProps['onLeafFaceClick'];
  onLeafFaceHover: BookMesh3DProps['onLeafFaceHover'];
  onLeafFaceOut: BookMesh3DProps['onLeafFaceOut'];
}

function CoverLeafMesh({
  leaf,
  totalLeaves,
  settledLeafIndex,
  bookTurnProgressRef,
  coverBoardGeo,
  coverFaceGeo,
  cornerCapGeo,
  leatherMat,
  brassMat,
  roughnessMap,
  bumpMap,
  onLeafFaceClick,
  onLeafFaceHover,
  onLeafFaceOut,
}: CoverLeafMeshProps) {
  const hingeRef = useRef<THREE.Group>(null);

  const isFrontActive =
    settledLeafIndex !== null &&
    ((settledLeafIndex === 0 && leaf.isFrontCover) ||
      (settledLeafIndex === totalLeaves - 1 && leaf.isBackCover));
  const isBackActive =
    settledLeafIndex !== null &&
    ((settledLeafIndex === totalLeaves && leaf.isBackCover) ||
      (settledLeafIndex === 1 && leaf.isFrontCover));

  useFrame(() => {
    const hinge = hingeRef.current;
    if (!hinge) return;

    const { rotationY, leafZ } = computeLeafTransform(
      leaf.leafIndex,
      totalLeaves,
      bookTurnProgressRef.current
    );
    hinge.rotation.y = rotationY;
    hinge.position.z = leafZ;
  });

  const handleFrontClick = (event: ThreeEvent<MouseEvent>) => {
    if (!isFrontActive || !event.uv) return;
    event.stopPropagation();
    onLeafFaceClick(leaf.leafIndex, 'front', event.uv.x, event.uv.y);
  };

  const handleBackClick = (event: ThreeEvent<MouseEvent>) => {
    if (!isBackActive || !event.uv) return;
    event.stopPropagation();
    onLeafFaceClick(leaf.leafIndex, 'back', 1 - event.uv.x, event.uv.y);
  };

  return (
    <group ref={hingeRef} position={[0, 0, 0]}>
      <mesh
        geometry={coverBoardGeo}
        material={leatherMat}
        raycast={NOOP_RAYCAST}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={cornerCapGeo}
        material={brassMat}
        raycast={NOOP_RAYCAST}
        position={[BOOK_COVER_W - 0.065, BOOK_COVER_H / 2 - 0.065, 0]}
      />
      <mesh
        geometry={cornerCapGeo}
        material={brassMat}
        raycast={NOOP_RAYCAST}
        position={[BOOK_COVER_W - 0.065, -BOOK_COVER_H / 2 + 0.065, 0]}
      />
      <mesh
        geometry={coverFaceGeo}
        position={[0, 0, BOOK_COVER_T * 0.5 + 0.0015]}
        raycast={isFrontActive ? THREE.Mesh.prototype.raycast : NOOP_RAYCAST}
        castShadow
        receiveShadow
        onClick={handleFrontClick}
        onPointerMove={(event) => {
          if (!isFrontActive || !event.uv) return;
          event.stopPropagation();
          onLeafFaceHover(leaf.leafIndex, 'front', event.uv.x, event.uv.y);
        }}
        onPointerOut={(event) => {
          if (!isFrontActive) return;
          event.stopPropagation();
          onLeafFaceOut();
        }}
      >
        <meshStandardMaterial
          map={leaf.frontTexture}
          roughness={0.68}
          metalness={0.08}
          roughnessMap={roughnessMap}
          bumpMap={bumpMap}
          bumpScale={0.014}
          side={THREE.FrontSide}
        />
      </mesh>
      <mesh
        geometry={coverFaceGeo}
        position={[0, 0, -BOOK_COVER_T * 0.5 - 0.0015]}
        raycast={isBackActive ? THREE.Mesh.prototype.raycast : NOOP_RAYCAST}
        castShadow
        receiveShadow
        onClick={handleBackClick}
        onPointerMove={(event) => {
          if (!isBackActive || !event.uv) return;
          event.stopPropagation();
          onLeafFaceHover(leaf.leafIndex, 'back', 1 - event.uv.x, event.uv.y);
        }}
        onPointerOut={(event) => {
          if (!isBackActive) return;
          event.stopPropagation();
          onLeafFaceOut();
        }}
      >
        <meshStandardMaterial
          map={leaf.backTexture}
          roughness={0.68}
          metalness={0.08}
          roughnessMap={roughnessMap}
          bumpMap={bumpMap}
          bumpScale={0.014}
          side={THREE.BackSide}
        />
      </mesh>
    </group>
  );
}

interface PaperLeafMeshProps {
  leaf: BookLeafRenderItem;
  totalLeaves: number;
  settledLeafIndex: number | null;
  bookTurnProgressRef: MutableRefObject<number>;
  onLeafFaceClick: BookMesh3DProps['onLeafFaceClick'];
  onLeafFaceHover: BookMesh3DProps['onLeafFaceHover'];
  onLeafFaceOut: BookMesh3DProps['onLeafFaceOut'];
}

function PaperLeafMesh({
  leaf,
  totalLeaves,
  settledLeafIndex,
  bookTurnProgressRef,
  onLeafFaceClick,
  onLeafFaceHover,
  onLeafFaceOut,
}: PaperLeafMeshProps) {
  const hingeRef = useRef<THREE.Group>(null);
  const wasCurvedRef = useRef(false);

  const isSpreadOpen =
    settledLeafIndex !== null &&
    settledLeafIndex >= 1 &&
    settledLeafIndex <= totalLeaves - 1;
  const isFrontActive = isSpreadOpen && leaf.leafIndex === settledLeafIndex;
  const isBackActive = isSpreadOpen && leaf.leafIndex === settledLeafIndex - 1;

  const { sheetGeometry, basePositions } = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(
      BOOK_PAGE_W,
      BOOK_PAGE_H,
      SHEET_SEGS_X,
      SHEET_SEGS_Y
    );
    geometry.translate(BOOK_PAGE_W * 0.5, 0, 0);
    const positions = new Float32Array(
      (geometry.attributes.position as THREE.BufferAttribute).array
    );
    return { sheetGeometry: geometry, basePositions: positions };
  }, []);

  useEffect(() => {
    return () => {
      sheetGeometry.dispose();
    };
  }, [sheetGeometry]);

  useFrame(() => {
    const hinge = hingeRef.current;
    if (!hinge) return;

    const { localFlip, rotationY, leafZ } = computeLeafTransform(
      leaf.leafIndex,
      totalLeaves,
      bookTurnProgressRef.current
    );
    hinge.rotation.y = rotationY;
    hinge.position.z = leafZ;

    if (localFlip > 0.0005 && localFlip < 0.9995) {
      deformSheetGeometry(sheetGeometry, basePositions, localFlip);
      wasCurvedRef.current = true;
    } else if (wasCurvedRef.current) {
      restoreFlatSheetGeometry(sheetGeometry, basePositions);
      wasCurvedRef.current = false;
    }
  });

  const handleFrontClick = (event: ThreeEvent<MouseEvent>) => {
    if (!isFrontActive || !event.uv) return;
    event.stopPropagation();
    onLeafFaceClick(leaf.leafIndex, 'front', event.uv.x, event.uv.y);
  };

  const handleBackClick = (event: ThreeEvent<MouseEvent>) => {
    if (!isBackActive || !event.uv) return;
    event.stopPropagation();
    onLeafFaceClick(leaf.leafIndex, 'back', 1 - event.uv.x, event.uv.y);
  };

  return (
    <group ref={hingeRef} position={[0, 0, 0]}>
      <mesh
        geometry={sheetGeometry}
        position={[0, 0, 0.0015]}
        raycast={isFrontActive ? THREE.Mesh.prototype.raycast : NOOP_RAYCAST}
        castShadow
        receiveShadow
        onClick={handleFrontClick}
        onPointerMove={(event) => {
          if (!isFrontActive || !event.uv) return;
          event.stopPropagation();
          onLeafFaceHover(leaf.leafIndex, 'front', event.uv.x, event.uv.y);
        }}
        onPointerOut={(event) => {
          if (!isFrontActive) return;
          event.stopPropagation();
          onLeafFaceOut();
        }}
      >
        <meshStandardMaterial
          map={leaf.frontTexture}
          roughness={0.88}
          metalness={0.02}
          side={THREE.FrontSide}
        />
      </mesh>
      <mesh
        geometry={sheetGeometry}
        position={[0, 0, -0.0015]}
        raycast={isBackActive ? THREE.Mesh.prototype.raycast : NOOP_RAYCAST}
        castShadow
        receiveShadow
        onClick={handleBackClick}
        onPointerMove={(event) => {
          if (!isBackActive || !event.uv) return;
          event.stopPropagation();
          onLeafFaceHover(leaf.leafIndex, 'back', 1 - event.uv.x, event.uv.y);
        }}
        onPointerOut={(event) => {
          if (!isBackActive) return;
          event.stopPropagation();
          onLeafFaceOut();
        }}
      >
        <meshStandardMaterial
          map={leaf.backTexture}
          roughness={0.88}
          metalness={0.02}
          side={THREE.BackSide}
        />
      </mesh>
    </group>
  );
}

export function BookMesh3D({
  leaves,
  settledLeafIndex,
  bookTurnProgressRef,
  onLeafFaceClick,
  onLeafFaceHover,
  onLeafFaceOut,
}: BookMesh3DProps) {
  const bookRootRef = useRef<THREE.Group>(null);
  const spineGroupRef = useRef<THREE.Group>(null);
  const ringsGroupRef = useRef<THREE.Group>(null);
  const gutterMeshRef = useRef<THREE.Mesh>(null);

  const leatherPbr = useMemo(() => createLeatherPbrTextures(), []);
  const pageEdgeTex = useMemo(() => createPageEdgeTexture(), []);

  const geometries = useMemo(() => {
    const coverBoard = new THREE.BoxGeometry(
      BOOK_COVER_W,
      BOOK_COVER_H,
      BOOK_COVER_T
    );
    coverBoard.translate(BOOK_COVER_W * 0.5, 0, 0);

    const coverFace = new THREE.PlaneGeometry(BOOK_COVER_W, BOOK_COVER_H);
    coverFace.translate(BOOK_COVER_W * 0.5, 0, 0);

    const cornerCap = new THREE.BoxGeometry(0.14, 0.14, BOOK_COVER_T + 0.008);

    // Half-cylinder vertices sit strictly in z <= 0 so the spine never penetrates open pages.
    const spine = new THREE.CylinderGeometry(
      0.078,
      0.078,
      BOOK_COVER_H,
      20,
      1,
      false,
      Math.PI * 0.5,
      Math.PI
    );

    const bindingRing = new THREE.TorusGeometry(0.024, 0.0045, 10, 22, Math.PI);
    const gutterCrease = new THREE.PlaneGeometry(0.05, BOOK_PAGE_H);

    return {
      coverBoard,
      coverFace,
      cornerCap,
      spine,
      bindingRing,
      gutterCrease,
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
    const gutterMat = new THREE.MeshBasicMaterial({
      color: '#1A1512',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });

    return {
      leatherMat,
      brassMat,
      gutterMat,
    };
  }, [leatherPbr]);

  useEffect(() => {
    return () => {
      leatherPbr.dispose();
      pageEdgeTex.dispose();
      geometries.coverBoard.dispose();
      geometries.coverFace.dispose();
      geometries.cornerCap.dispose();
      geometries.spine.dispose();
      geometries.bindingRing.dispose();
      geometries.gutterCrease.dispose();
      sharedMaterials.leatherMat.dispose();
      sharedMaterials.brassMat.dispose();
      sharedMaterials.gutterMat.dispose();
    };
  }, [leatherPbr, pageEdgeTex, geometries, sharedMaterials]);

  useFrame(() => {
    const totalLeaves = leaves.length;
    const progress = bookTurnProgressRef.current;

    if (bookRootRef.current) {
      bookRootRef.current.position.x = computeBookCenterX(progress, totalLeaves);
    }

    const openness = THREE.MathUtils.smoothstep(
      Math.min(progress, totalLeaves - progress),
      0.2,
      0.85
    );

    if (spineGroupRef.current) {
      const baseClosedSpineZ = -COVER_EXTRA_GAP - BOOK_COVER_T * 0.5 - 0.014;
      spineGroupRef.current.position.z = baseClosedSpineZ - openness * 0.085;
    }

    if (ringsGroupRef.current) {
      ringsGroupRef.current.visible = openness > 0.15;
      ringsGroupRef.current.position.z =
        Math.max(0, (totalLeaves - 1) * LEAF_Z_STEP * 0.45) - 0.008;
    }

    if (gutterMeshRef.current) {
      gutterMeshRef.current.visible = openness > 0.15;
      gutterMeshRef.current.position.z = -0.004;
    }
  });

  const totalLeaves = leaves.length;

  return (
    <group ref={bookRootRef} name="wishlist-book-root">
      {/* Recessed Rear Leather Spine (always at negative Z behind the paper block) */}
      <group
        ref={spineGroupRef}
        position={[0, 0, -COVER_EXTRA_GAP - BOOK_COVER_T * 0.5 - 0.014]}
      >
        <mesh
          geometry={geometries.spine}
          material={sharedMaterials.leatherMat}
          raycast={NOOP_RAYCAST}
          castShadow
          receiveShadow
        />
      </group>

      {/* Subtle Open Center Gutter Crease & 4 Neat Binding Rings */}
      <mesh
        ref={gutterMeshRef}
        geometry={geometries.gutterCrease}
        material={sharedMaterials.gutterMat}
        raycast={NOOP_RAYCAST}
        visible={false}
      />
      <group ref={ringsGroupRef} visible={false}>
        {SPINE_RIB_OFFSETS.map((yPos) => (
          <mesh
            key={yPos}
            geometry={geometries.bindingRing}
            material={sharedMaterials.brassMat}
            raycast={NOOP_RAYCAST}
            position={[0, yPos, 0]}
            rotation={[Math.PI * 0.5, 0, 0]}
          />
        ))}
      </group>

      {/* Physical Multi-Leaf Stack */}
      {leaves.map((leaf) =>
        leaf.isFrontCover || leaf.isBackCover ? (
          <CoverLeafMesh
            key={leaf.leafIndex}
            leaf={leaf}
            totalLeaves={totalLeaves}
            settledLeafIndex={settledLeafIndex}
            bookTurnProgressRef={bookTurnProgressRef}
            coverBoardGeo={geometries.coverBoard}
            coverFaceGeo={geometries.coverFace}
            cornerCapGeo={geometries.cornerCap}
            leatherMat={sharedMaterials.leatherMat}
            brassMat={sharedMaterials.brassMat}
            roughnessMap={leatherPbr.roughnessMap}
            bumpMap={leatherPbr.bumpMap}
            onLeafFaceClick={onLeafFaceClick}
            onLeafFaceHover={onLeafFaceHover}
            onLeafFaceOut={onLeafFaceOut}
          />
        ) : (
          <PaperLeafMesh
            key={leaf.leafIndex}
            leaf={leaf}
            totalLeaves={totalLeaves}
            settledLeafIndex={settledLeafIndex}
            bookTurnProgressRef={bookTurnProgressRef}
            onLeafFaceClick={onLeafFaceClick}
            onLeafFaceHover={onLeafFaceHover}
            onLeafFaceOut={onLeafFaceOut}
          />
        )
      )}
    </group>
  );
}
