'use client';

import { Suspense, useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { BookPageModel } from '@/lib/bookPagination';
import { GlbErrorBoundary } from '@/components/canvas/GlbModelBoundary';
import {
  DRACO_DECODER_PATH,
  WISHLIST_BOOK_KIT_GLB,
  configureGltfDecoder,
  extractWishlistBookKitAssets,
} from '@/lib/gltfLoaderConfig';
import {
  applyPhotorealisticPbrToMaterial,
  getPbrNormalRoughnessPair,
} from '@/lib/pbrTextureRegistry';
import { createPageEdgeTexture } from '@/lib/bookPageTextures';

configureGltfDecoder();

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
  onCoverFaceClick: (leafIndex: number, face: 'front' | 'back') => void;
  onCoverHover: (hovered: boolean) => void;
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

function BookSpineBackGlb() {
  const { scene } = useGLTF(WISHLIST_BOOK_KIT_GLB, DRACO_DECODER_PATH);
  const kit = useMemo(() => extractWishlistBookKitAssets(scene), [scene]);

  return (
    <group name="book-spine-back-glb">
      {kit.spineBackParts.map((part) => (
        <mesh
          key={part.name}
          geometry={part.geometry}
          material={part.material}
          raycast={NOOP_RAYCAST}
          castShadow={part.castShadow}
          receiveShadow={part.receiveShadow}
        />
      ))}
    </group>
  );
}

function BookBinderRingsGlb() {
  const { scene } = useGLTF(WISHLIST_BOOK_KIT_GLB, DRACO_DECODER_PATH);
  const kit = useMemo(() => extractWishlistBookKitAssets(scene), [scene]);

  return (
    <>
      {SPINE_RIB_OFFSETS.map((yPos) => (
        <group key={yPos} position={[0, yPos, 0]} rotation={[0, 0, 0]}>
          {kit.binderRingParts.map((part) => (
            <mesh
              key={part.name}
              geometry={part.geometry}
              material={part.material}
              raycast={NOOP_RAYCAST}
              castShadow={part.castShadow}
              receiveShadow={part.receiveShadow}
            />
          ))}
        </group>
      ))}
    </>
  );
}

interface CoverEmbossFacesProps {
  leaf: BookLeafRenderItem;
  geometry: THREE.PlaneGeometry;
  zOffset: number;
  isFrontCoverClosed: boolean;
  isBackCoverClosed: boolean;
  leatherNormalMap: THREE.Texture | null;
  leatherRoughnessMap: THREE.Texture | null;
  leatherNormalScale: THREE.Vector2;
  polygonOffset?: boolean;
  onFrontClick: (event: ThreeEvent<MouseEvent>) => void;
  onBackClick: (event: ThreeEvent<MouseEvent>) => void;
  onCoverHover: BookMesh3DProps['onCoverHover'];
}

function CoverEmbossFaces({
  leaf,
  geometry,
  zOffset,
  isFrontCoverClosed,
  isBackCoverClosed,
  leatherNormalMap,
  leatherRoughnessMap,
  leatherNormalScale,
  polygonOffset = false,
  onFrontClick,
  onBackClick,
  onCoverHover,
}: CoverEmbossFacesProps) {
  return (
    <>
      <mesh
        geometry={geometry}
        position={[0, 0, zOffset]}
        raycast={isFrontCoverClosed ? THREE.Mesh.prototype.raycast : NOOP_RAYCAST}
        castShadow
        receiveShadow
        onClick={onFrontClick}
        onPointerMove={(event) => {
          if (!isFrontCoverClosed) return;
          event.stopPropagation();
          onCoverHover(true);
        }}
        onPointerOut={(event) => {
          if (!isFrontCoverClosed) return;
          event.stopPropagation();
          onCoverHover(false);
        }}
      >
        <meshStandardMaterial
          map={leaf.frontTexture}
          roughness={0.7}
          metalness={0.06}
          normalMap={leatherNormalMap ?? undefined}
          normalScale={leatherNormalScale}
          roughnessMap={leatherRoughnessMap ?? undefined}
          envMapIntensity={0.9}
          side={THREE.FrontSide}
          polygonOffset={polygonOffset}
          polygonOffsetFactor={polygonOffset ? -1 : 0}
          polygonOffsetUnits={polygonOffset ? -1 : 0}
        />
      </mesh>
      <mesh
        geometry={geometry}
        position={[0, 0, -zOffset]}
        raycast={isBackCoverClosed ? THREE.Mesh.prototype.raycast : NOOP_RAYCAST}
        castShadow
        receiveShadow
        onClick={onBackClick}
        onPointerMove={(event) => {
          if (!isBackCoverClosed) return;
          event.stopPropagation();
          onCoverHover(true);
        }}
        onPointerOut={(event) => {
          if (!isBackCoverClosed) return;
          event.stopPropagation();
          onCoverHover(false);
        }}
      >
        <meshStandardMaterial
          map={leaf.backTexture}
          roughness={0.7}
          metalness={0.06}
          normalMap={leatherNormalMap ?? undefined}
          normalScale={leatherNormalScale}
          roughnessMap={leatherRoughnessMap ?? undefined}
          envMapIntensity={0.9}
          side={THREE.BackSide}
          polygonOffset={polygonOffset}
          polygonOffsetFactor={polygonOffset ? -1 : 0}
          polygonOffsetUnits={polygonOffset ? -1 : 0}
        />
      </mesh>
    </>
  );
}

interface CoverHardwareGlbProps {
  leaf: BookLeafRenderItem;
  glbCoverFaceGeo: THREE.PlaneGeometry;
  isFrontCoverClosed: boolean;
  isBackCoverClosed: boolean;
  leatherNormalMap: THREE.Texture | null;
  leatherRoughnessMap: THREE.Texture | null;
  leatherNormalScale: THREE.Vector2;
  onFrontClick: (event: ThreeEvent<MouseEvent>) => void;
  onBackClick: (event: ThreeEvent<MouseEvent>) => void;
  onCoverHover: BookMesh3DProps['onCoverHover'];
}

function CoverHardwareGlb({
  leaf,
  glbCoverFaceGeo,
  isFrontCoverClosed,
  isBackCoverClosed,
  leatherNormalMap,
  leatherRoughnessMap,
  leatherNormalScale,
  onFrontClick,
  onBackClick,
  onCoverHover,
}: CoverHardwareGlbProps) {
  const { scene } = useGLTF(WISHLIST_BOOK_KIT_GLB, DRACO_DECODER_PATH);
  const kit = useMemo(() => extractWishlistBookKitAssets(scene), [scene]);

  return (
    <>
      <group name="book-leather-cover-shell-glb">
        {kit.coverShellParts.map((part) => (
          <mesh
            key={part.name}
            geometry={part.geometry}
            material={part.material}
            raycast={NOOP_RAYCAST}
            castShadow={part.castShadow}
            receiveShadow={part.receiveShadow}
          />
        ))}
      </group>
      <group
        position={[BOOK_COVER_W - 0.065, BOOK_COVER_H / 2 - 0.065, 0]}
        rotation={[0, 0, 0]}
      >
        {kit.brassCornerGuardParts.map((part) => (
          <mesh
            key={part.name}
            geometry={part.geometry}
            material={part.material}
            raycast={NOOP_RAYCAST}
            castShadow={part.castShadow}
            receiveShadow={part.receiveShadow}
          />
        ))}
      </group>
      <group
        position={[BOOK_COVER_W - 0.065, -BOOK_COVER_H / 2 + 0.065, 0]}
        rotation={[0, 0, -Math.PI / 2]}
      >
        {kit.brassCornerGuardParts.map((part) => (
          <mesh
            key={part.name}
            geometry={part.geometry}
            material={part.material}
            raycast={NOOP_RAYCAST}
            castShadow={part.castShadow}
            receiveShadow={part.receiveShadow}
          />
        ))}
      </group>
      <CoverEmbossFaces
        leaf={leaf}
        geometry={glbCoverFaceGeo}
        zOffset={BOOK_COVER_T * 0.5 + 0.0012}
        isFrontCoverClosed={isFrontCoverClosed}
        isBackCoverClosed={isBackCoverClosed}
        leatherNormalMap={leatherNormalMap}
        leatherRoughnessMap={leatherRoughnessMap}
        leatherNormalScale={leatherNormalScale}
        polygonOffset
        onFrontClick={onFrontClick}
        onBackClick={onBackClick}
        onCoverHover={onCoverHover}
      />
    </>
  );
}

interface CoverLeafMeshProps {
  leaf: BookLeafRenderItem;
  totalLeaves: number;
  settledLeafIndex: number | null;
  bookTurnProgressRef: MutableRefObject<number>;
  coverBoardGeo: THREE.BoxGeometry;
  coverFaceGeo: THREE.PlaneGeometry;
  glbCoverFaceGeo: THREE.PlaneGeometry;
  cornerCapGeo: THREE.BoxGeometry;
  leatherMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  leatherNormalMap: THREE.Texture | null;
  leatherRoughnessMap: THREE.Texture | null;
  leatherNormalScale: THREE.Vector2;
  onCoverFaceClick: BookMesh3DProps['onCoverFaceClick'];
  onCoverHover: BookMesh3DProps['onCoverHover'];
}

function CoverLeafMesh({
  leaf,
  totalLeaves,
  settledLeafIndex,
  bookTurnProgressRef,
  coverBoardGeo,
  coverFaceGeo,
  glbCoverFaceGeo,
  cornerCapGeo,
  leatherMat,
  brassMat,
  leatherNormalMap,
  leatherRoughnessMap,
  leatherNormalScale,
  onCoverFaceClick,
  onCoverHover,
}: CoverLeafMeshProps) {
  const hingeRef = useRef<THREE.Group>(null);

  const isFrontCoverClosed =
    settledLeafIndex !== null && settledLeafIndex === 0 && leaf.isFrontCover;
  const isBackCoverClosed =
    settledLeafIndex !== null &&
    settledLeafIndex === totalLeaves &&
    leaf.isBackCover;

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
    if (!isFrontCoverClosed) return;
    event.stopPropagation();
    onCoverFaceClick(leaf.leafIndex, 'front');
  };

  const handleBackClick = (event: ThreeEvent<MouseEvent>) => {
    if (!isBackCoverClosed) return;
    event.stopPropagation();
    onCoverFaceClick(leaf.leafIndex, 'back');
  };

  const proceduralCoverHardware = (
    <>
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
      <CoverEmbossFaces
        leaf={leaf}
        geometry={coverFaceGeo}
        zOffset={BOOK_COVER_T * 0.5 + 0.0015}
        isFrontCoverClosed={isFrontCoverClosed}
        isBackCoverClosed={isBackCoverClosed}
        leatherNormalMap={leatherNormalMap}
        leatherRoughnessMap={leatherRoughnessMap}
        leatherNormalScale={leatherNormalScale}
        onFrontClick={handleFrontClick}
        onBackClick={handleBackClick}
        onCoverHover={onCoverHover}
      />
    </>
  );

  return (
    <group ref={hingeRef} position={[0, 0, 0]}>
      <GlbErrorBoundary fallback={proceduralCoverHardware}>
        <Suspense fallback={proceduralCoverHardware}>
          <CoverHardwareGlb
            leaf={leaf}
            glbCoverFaceGeo={glbCoverFaceGeo}
            isFrontCoverClosed={isFrontCoverClosed}
            isBackCoverClosed={isBackCoverClosed}
            leatherNormalMap={leatherNormalMap}
            leatherRoughnessMap={leatherRoughnessMap}
            leatherNormalScale={leatherNormalScale}
            onFrontClick={handleFrontClick}
            onBackClick={handleBackClick}
            onCoverHover={onCoverHover}
          />
        </Suspense>
      </GlbErrorBoundary>
    </group>
  );
}

interface PaperLeafMeshProps {
  leaf: BookLeafRenderItem;
  totalLeaves: number;
  bookTurnProgressRef: MutableRefObject<number>;
}

function PaperLeafMesh({
  leaf,
  totalLeaves,
  bookTurnProgressRef,
}: PaperLeafMeshProps) {
  const hingeRef = useRef<THREE.Group>(null);
  const wasCurvedRef = useRef(false);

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

  return (
    <group ref={hingeRef} position={[0, 0, 0]}>
      <mesh
        geometry={sheetGeometry}
        position={[0, 0, 0.0015]}
        raycast={NOOP_RAYCAST}
        castShadow
        receiveShadow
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
        raycast={NOOP_RAYCAST}
        castShadow
        receiveShadow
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
  onCoverFaceClick,
  onCoverHover,
}: BookMesh3DProps) {
  const bookRootRef = useRef<THREE.Group>(null);
  const spineGroupRef = useRef<THREE.Group>(null);
  const ringsGroupRef = useRef<THREE.Group>(null);
  const gutterMeshRef = useRef<THREE.Mesh>(null);

  const leatherPbr = useMemo(() => {
    const ownedTextures: THREE.Texture[] = [];
    const trackOwnedTexture = (texture: THREE.Texture) => {
      ownedTextures.push(texture);
    };
    const { normalMap, roughnessMap } = getPbrNormalRoughnessPair(
      'leather',
      [2, 2],
      trackOwnedTexture
    );
    const normalScale = new THREE.Vector2(0.55, 0.55);
    return {
      normalMap,
      roughnessMap,
      normalScale,
      ownedTextures,
      trackOwnedTexture,
    };
  }, []);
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

    // Inset plane rests cleanly on BookLeatherCoverShell's flat center plateau (x: 0.068..1.860, y: -1.220..1.220)
    const glbCoverFace = new THREE.PlaneGeometry(1.792, 2.44);
    glbCoverFace.translate(0.964, 0, 0);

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
      glbCoverFace,
      cornerCap,
      spine,
      bindingRing,
      gutterCrease,
    };
  }, []);

  const sharedMaterials = useMemo(() => {
    const ownedTextures: THREE.Texture[] = [];
    const trackOwnedTexture = (texture: THREE.Texture) => {
      ownedTextures.push(texture);
    };

    const leatherMat = new THREE.MeshStandardMaterial({
      color: '#231813',
      roughness: 0.72,
      metalness: 0.06,
    });
    applyPhotorealisticPbrToMaterial(leatherMat, 'leather', {
      repeat: [2, 2],
      color: '#231813',
      normalScale: [0.55, 0.55],
      roughness: 0.72,
      metalness: 0.06,
      envMapIntensity: 0.9,
      trackOwnedTexture,
    });

    const brassMat = new THREE.MeshStandardMaterial({
      color: '#A68A64',
      roughness: 0.3,
      metalness: 0.85,
    });
    applyPhotorealisticPbrToMaterial(brassMat, 'brass', {
      repeat: [1.5, 1.5],
      color: '#A68A64',
      roughness: 0.3,
      metalness: 0.85,
      envMapIntensity: 1.4,
      trackOwnedTexture,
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
      ownedTextures,
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const tex of leatherPbr.ownedTextures) {
        tex.dispose();
      }
      for (const tex of sharedMaterials.ownedTextures) {
        tex.dispose();
      }
      pageEdgeTex.dispose();
      geometries.coverBoard.dispose();
      geometries.coverFace.dispose();
      geometries.glbCoverFace.dispose();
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

  const proceduralSpine = (
    <mesh
      geometry={geometries.spine}
      material={sharedMaterials.leatherMat}
      raycast={NOOP_RAYCAST}
      castShadow
      receiveShadow
    />
  );

  const proceduralRings = (
    <>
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
    </>
  );

  return (
    <group ref={bookRootRef} name="wishlist-book-root">
      {/* Recessed Rear Leather Spine (always at negative Z behind the paper block) */}
      <group
        ref={spineGroupRef}
        position={[0, 0, -COVER_EXTRA_GAP - BOOK_COVER_T * 0.5 - 0.014]}
      >
        <GlbErrorBoundary fallback={proceduralSpine}>
          <Suspense fallback={proceduralSpine}>
            <BookSpineBackGlb />
          </Suspense>
        </GlbErrorBoundary>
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
        <GlbErrorBoundary fallback={proceduralRings}>
          <Suspense fallback={proceduralRings}>
            <BookBinderRingsGlb />
          </Suspense>
        </GlbErrorBoundary>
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
            glbCoverFaceGeo={geometries.glbCoverFace}
            cornerCapGeo={geometries.cornerCap}
            leatherMat={sharedMaterials.leatherMat}
            brassMat={sharedMaterials.brassMat}
            leatherNormalMap={leatherPbr.normalMap}
            leatherRoughnessMap={leatherPbr.roughnessMap}
            leatherNormalScale={leatherPbr.normalScale}
            onCoverFaceClick={onCoverFaceClick}
            onCoverHover={onCoverHover}
          />
        ) : (
          <PaperLeafMesh
            key={leaf.leafIndex}
            leaf={leaf}
            totalLeaves={totalLeaves}
            bookTurnProgressRef={bookTurnProgressRef}
          />
        )
      )}
    </group>
  );
}
