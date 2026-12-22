'use client';

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import type { WishlistItem } from '@/data/wishlist.config';
import {
  BOOK_DEFAULT_MAX_TEXT_WIDTH,
  getSpreadIndexForPage,
  paginateWishlistBook,
} from '@/lib/bookPagination';
import {
  BookPageTextureCache,
  createBookTextMeasurer,
  resolveBookFonts,
  waitForBookFonts,
  type BookFontSet,
} from '@/lib/bookPageTextures';
import {
  BOOK_PAGE_H,
  BOOK_PAGE_W,
  BookMesh3D,
  LEAF_Z_STEP,
  computeBookCenterX,
  type BookLeafRenderItem,
} from '@/components/wishlist/BookMesh3D';
import { QuillPen3D } from '@/components/wishlist/QuillPen3D';
import { audioManager } from '@/lib/audioManager';
import { isSoftwareWebGLRenderer } from '@/lib/pbrTextureRegistry';

export interface ProjectedRowHitbox {
  key: string;
  entryId: string;
  title: string;
  side: 'left' | 'right';
  pageIndex: number;
  pageNumber: number;
  startLine: number;
  endLine: number;
  yNormStart: number;
  yNormEnd: number;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
}

export type BookFocusMode =
  | {
      type: 'create';
      pageIndex: number;
      pageNumber: number;
      lineIndex: number;
      yNorm: number;
    }
  | {
      type: 'inspect-entry';
      entryId: string;
      side: 'left' | 'right';
      pageIndex: number;
      pageNumber: number;
      startLine: number;
      endLine: number;
      yNormStart: number;
      yNormEnd: number;
    };

export interface Book3DController {
  flipPage: (direction: 'next' | 'prev') => void;
  jumpToSpread: (targetCursor: number) => void;
  cancelDrag: () => void;
}

interface Book3DSceneProps {
  items: readonly WishlistItem[];
  isLoading: boolean;
  focusMode: BookFocusMode | null;
  isClosing: boolean;
  controllerRef: MutableRefObject<Book3DController | null>;
  onFlipSound: () => void;
  onFocusModeChange: (nextMode: BookFocusMode | null) => void;
  onRowHitboxesChange: (hitboxes: ProjectedRowHitbox[]) => void;
  onClosedComplete: () => void;
  children?: ReactNode;
}

interface BookMotionRuntime {
  progress: number;
  target: number;
  velocity: number;
  isDragging: boolean;
  didDrag: boolean;
  hasUserInteracted: boolean;
  totalLeaves: number;
}

interface PointerDragSession {
  pointerId: number;
  startX: number;
  startProgress: number;
  lastX: number;
  lastTime: number;
  velocityX: number;
  captured: boolean;
}

const COVER_HOLD_SECONDS = 0.45;
const DRAG_DEADZONE_PX = 12;
const FLICK_VEL_THRESHOLD = 0.45;
const SPRING_OMEGA = 9.2;
const SPRING_DAMPING = 2 * 0.96 * SPRING_OMEGA;
const OPEN_STAGE_TILT_X = -0.14;
const OPEN_LEAF_ROT_Y = -Math.PI * 0.985;
const ROW_HITBOX_U_MIN = 0.06;
const ROW_HITBOX_U_MAX = 0.94;
const HITBOX_EPSILON_PCT = 0.25;

const _cameraLookCurrent = new THREE.Vector3(0, -0.02, 0);
const _cameraLookDesired = new THREE.Vector3(0, -0.02, 0);
const _projTL = new THREE.Vector3();
const _projTR = new THREE.Vector3();
const _projBL = new THREE.Vector3();
const _projBR = new THREE.Vector3();

function haveHitboxesChanged(
  prev: readonly ProjectedRowHitbox[],
  next: readonly ProjectedRowHitbox[]
): boolean {
  if (prev.length !== next.length) {
    return true;
  }

  for (let i = 0; i < prev.length; i++) {
    const a = prev[i];
    const b = next[i];
    if (
      a.key !== b.key ||
      a.title !== b.title ||
      Math.abs(a.leftPct - b.leftPct) > HITBOX_EPSILON_PCT ||
      Math.abs(a.topPct - b.topPct) > HITBOX_EPSILON_PCT ||
      Math.abs(a.widthPct - b.widthPct) > HITBOX_EPSILON_PCT ||
      Math.abs(a.heightPct - b.heightPct) > HITBOX_EPSILON_PCT
    ) {
      return true;
    }
  }

  return false;
}

function getFocusPageCoordinates(
  focusMode: BookFocusMode,
  totalLeaves: number
): {
  localX: number;
  localY: number;
  localZ: number;
  worldY: number;
  worldZ: number;
} {
  const isLeft =
    focusMode.type === 'inspect-entry'
      ? focusMode.side === 'left'
      : focusMode.pageIndex % 2 === 1;
  const localX = isLeft ? -BOOK_PAGE_W * 0.5 : BOOK_PAGE_W * 0.5;
  const yNorm =
    focusMode.type === 'create'
      ? focusMode.yNorm
      : (focusMode.yNormStart + focusMode.yNormEnd) * 0.5;
  const localY = THREE.MathUtils.clamp(
    (0.5 - yNorm) * BOOK_PAGE_H,
    -BOOK_PAGE_H * 0.42,
    BOOK_PAGE_H * 0.42
  );
  const localZ = totalLeaves * LEAF_Z_STEP + 0.03;
  const worldY = localY * Math.cos(OPEN_STAGE_TILT_X);
  const worldZ = localY * Math.sin(OPEN_STAGE_TILT_X) + localZ;

  return { localX, localY, localZ, worldY, worldZ };
}

function syncBookCameraPose(
  camera: THREE.Camera,
  aspect: number,
  isBookOpen: boolean,
  focusMode: BookFocusMode | null,
  totalLeaves: number,
  safeDelta: number
): void {
  const isNarrow = aspect < 0.85;
  let targetX = 0;
  let targetY = 0.04;
  let targetZ = 5.35;

  if (!isBookOpen) {
    targetZ = isNarrow ? Math.max(6.4, 1.1 / Math.max(0.28, aspect * 0.325)) : 4.65;
    _cameraLookDesired.set(camera.position.x * 0.85, -0.02, 0);
  } else if (focusMode !== null) {
    const coords = getFocusPageCoordinates(focusMode, totalLeaves);
    targetX = coords.localX * 0.94;
    targetY = coords.worldY * 0.92 + 0.03;
    targetZ = isNarrow ? 3.55 : 2.65;
    _cameraLookDesired.set(coords.localX, coords.worldY, coords.worldZ);
  } else {
    targetZ = isNarrow ? Math.max(7.2, 2.04 / Math.max(0.28, aspect * 0.325)) : 5.35;
    _cameraLookDesired.set(camera.position.x * 0.85, -0.02, 0);
  }

  const alpha = 1 - Math.exp(-6.2 * safeDelta);
  camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, alpha);
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, alpha);
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, alpha);
  _cameraLookCurrent.lerp(_cameraLookDesired, alpha);
  camera.lookAt(_cameraLookCurrent);
}

function integrateMagneticSpring(
  motion: BookMotionRuntime,
  dt: number,
  maxProgress: number
): void {
  const substeps = 2;
  const h = dt / substeps;

  for (let i = 0; i < substeps; i++) {
    const displacement = motion.progress - motion.target;
    const accel =
      -SPRING_OMEGA * SPRING_OMEGA * displacement -
      SPRING_DAMPING * motion.velocity;
    motion.velocity += accel * h;
    motion.progress += motion.velocity * h;
  }

  motion.progress = THREE.MathUtils.clamp(motion.progress, 0, maxProgress);

  if (
    Math.abs(motion.target - motion.progress) < 0.0005 &&
    Math.abs(motion.velocity) < 0.002
  ) {
    motion.progress = motion.target;
    motion.velocity = 0;
  }
}

const BookStudioEnvironment = memo(function BookStudioEnvironment({
  resolution,
}: {
  resolution: number;
}) {
  return (
    <Environment
      resolution={resolution}
      frames={1}
      environmentIntensity={0.85}
    >
      <Lightformer
        form="rect"
        intensity={1.6}
        color="#F5E6CE"
        position={[0, 5, 3]}
        rotation={[Math.PI / 4, 0, 0]}
        scale={[8, 6, 1]}
      />
      <Lightformer
        form="rect"
        intensity={0.85}
        color="#D6B98C"
        position={[-5, 1.5, 2]}
        rotation={[0, Math.PI / 2.2, 0]}
        scale={[6, 4, 1]}
      />
      <Lightformer
        form="rect"
        intensity={0.85}
        color="#D6B98C"
        position={[5, 1.5, 2]}
        rotation={[0, -Math.PI / 2.2, 0]}
        scale={[6, 4, 1]}
      />
      <Lightformer
        form="rect"
        intensity={0.22}
        color="#1E1B18"
        position={[0, -4, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[10, 10, 1]}
      />
    </Environment>
  );
});

interface BookStageContentProps extends Omit<Book3DSceneProps, 'children'> {
  fonts: BookFontSet;
  isSoftwareRenderer: boolean;
  motionRef: MutableRefObject<BookMotionRuntime>;
  bookTurnProgressRef: MutableRefObject<number>;
  cancelDrag: () => void;
}

function BookStageContent({
  items,
  isLoading,
  focusMode,
  isClosing,
  controllerRef,
  fonts,
  isSoftwareRenderer,
  motionRef,
  bookTurnProgressRef,
  cancelDrag,
  onFlipSound,
  onFocusModeChange,
  onRowHitboxesChange,
  onClosedComplete,
}: BookStageContentProps) {
  const { camera, size } = useThree();
  const stageGroupRef = useRef<THREE.Group>(null);
  const [isBookOpen, setIsBookOpen] = useState(false);
  const isBookOpenRef = useRef(false);
  const [settledLeafIndex, setSettledLeafIndex] = useState<number | null>(0);
  const settledLeafRef = useRef<number | null>(0);
  const lastCommittedLeafRef = useRef<number>(0);
  const lastHitboxesRef = useRef<ProjectedRowHitbox[]>([]);

  const openTimerRef = useRef(0);
  const closeSignaledRef = useRef(false);

  const measureWidth = useMemo(() => createBookTextMeasurer(), []);
  const textureCache = useMemo(() => new BookPageTextureCache(), []);
  const itemsById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items]
  );
  const pagination = useMemo(
    () =>
      paginateWishlistBook(
        items,
        measureWidth,
        BOOK_DEFAULT_MAX_TEXT_WIDTH,
        fonts.handwriting
      ),
    [items, measureWidth, fonts.handwriting]
  );

  const totalLeaves = pagination.leaves.length;

  const leafRenderItems = useMemo<BookLeafRenderItem[]>(() => {
    return pagination.leaves.map((leaf) => ({
      leafIndex: leaf.leafIndex,
      frontPage: leaf.front,
      backPage: leaf.back,
      frontTexture: textureCache.getOrCreate(leaf.front, {
        fonts,
        isLoading,
      }),
      backTexture: textureCache.getOrCreate(leaf.back, {
        fonts,
        isLoading,
        mirrored: true,
      }),
      isFrontCover: leaf.leafIndex === 0,
      isBackCover: leaf.leafIndex === pagination.leaves.length - 1,
    }));
  }, [pagination.leaves, textureCache, fonts, isLoading]);

  const quillCreateTargetPos = useMemo<readonly [number, number, number] | null>(
    () => {
      if (focusMode?.type !== 'create') {
        return null;
      }
      const coords = getFocusPageCoordinates(focusMode, totalLeaves);
      return [coords.localX, coords.localY, coords.localZ];
    },
    [focusMode, totalLeaves]
  );

  useEffect(() => {
    const motion = motionRef.current;
    motion.totalLeaves = totalLeaves;
    motion.progress = THREE.MathUtils.clamp(motion.progress, 0, totalLeaves);
    motion.target = THREE.MathUtils.clamp(motion.target, 0, totalLeaves);
    lastCommittedLeafRef.current = Math.min(
      lastCommittedLeafRef.current,
      totalLeaves
    );
    bookTurnProgressRef.current = motion.progress;
  }, [totalLeaves, motionRef, bookTurnProgressRef]);

  useEffect(() => {
    const validSlotKeys = new Set<string>();
    for (const page of pagination.pages) {
      validSlotKeys.add(`${page.pageKey}:normal`);
      validSlotKeys.add(`${page.pageKey}:mirror`);
    }
    textureCache.prune(validSlotKeys);
  }, [pagination.pages, textureCache]);

  useEffect(() => {
    return () => {
      textureCache.disposeAll();
      lastHitboxesRef.current = [];
      onRowHitboxesChange([]);
    };
  }, [textureCache, onRowHitboxesChange]);

  const flipPage = useCallback(
    (direction: 'next' | 'prev') => {
      const motion = motionRef.current;
      if (isClosing || focusMode !== null || motion.isDragging) return;

      motion.hasUserInteracted = true;
      const baseTarget = Math.round(motion.target);
      const nextTarget =
        direction === 'next'
          ? Math.min(totalLeaves, baseTarget + 1)
          : Math.max(0, baseTarget - 1);

      if (nextTarget === baseTarget) return;

      motion.target = nextTarget;
    },
    [isClosing, focusMode, totalLeaves, motionRef]
  );

  useEffect(() => {
    controllerRef.current = {
      flipPage,
      jumpToSpread: (targetSpread: number) => {
        const motion = motionRef.current;
        motion.hasUserInteracted = true;
        motion.target = THREE.MathUtils.clamp(
          targetSpread + 1,
          0,
          totalLeaves
        );
      },
      cancelDrag,
    };
    return () => {
      controllerRef.current = null;
    };
  }, [controllerRef, flipPage, totalLeaves, motionRef, cancelDrag]);

  useFrame((_, delta) => {
    const safeDelta = Math.min(delta, 0.05);
    const stage = stageGroupRef.current;
    const motion = motionRef.current;
    if (!stage) return;

    if (!isClosing) {
      if (!motion.hasUserInteracted) {
        openTimerRef.current += safeDelta;
        if (openTimerRef.current >= COVER_HOLD_SECONDS) {
          motion.hasUserInteracted = true;
          motion.target = 1;
        }
      }

      if (!motion.isDragging) {
        integrateMagneticSpring(motion, safeDelta, totalLeaves);
      }

      bookTurnProgressRef.current = motion.progress;

      const openNow =
        motion.progress >= 0.45 && motion.progress <= totalLeaves - 0.45;
      if (openNow !== isBookOpenRef.current) {
        isBookOpenRef.current = openNow;
        setIsBookOpen(openNow);
      }

      const nearestLeaf = Math.round(motion.progress);
      const isLeafSettled =
        !motion.isDragging &&
        !isClosing &&
        Math.abs(motion.progress - nearestLeaf) <= 0.12;

      if (isLeafSettled && nearestLeaf !== lastCommittedLeafRef.current) {
        lastCommittedLeafRef.current = nearestLeaf;
        audioManager.playPaperFlipFoley();
      }

      const nextSettled =
        isLeafSettled && focusMode === null ? nearestLeaf : null;
      if (nextSettled !== settledLeafRef.current) {
        settledLeafRef.current = nextSettled;
        setSettledLeafIndex(nextSettled);
      }

      const aspect = size.width / Math.max(1, size.height);
      syncBookCameraPose(
        camera,
        aspect,
        openNow,
        focusMode,
        totalLeaves,
        safeDelta
      );

      const posAlpha = 1 - Math.exp(-6.2 * safeDelta);
      const targetStageRotX = openNow ? OPEN_STAGE_TILT_X : -0.06;
      stage.position.x = 0;
      stage.position.y = THREE.MathUtils.lerp(stage.position.y, 0, posAlpha);
      stage.rotation.x = THREE.MathUtils.lerp(
        stage.rotation.x,
        targetStageRotX,
        posAlpha
      );

      const canShowHitboxes =
        !motion.isDragging &&
        focusMode === null &&
        nearestLeaf >= 1 &&
        nearestLeaf <= totalLeaves - 1 &&
        Math.abs(motion.progress - nearestLeaf) < 0.04;

      if (!canShowHitboxes) {
        if (lastHitboxesRef.current.length > 0) {
          lastHitboxesRef.current = [];
          onRowHitboxesChange([]);
        }
      } else {
        stage.updateMatrixWorld();
        const centerX = computeBookCenterX(motion.progress, totalLeaves);
        const cosT = Math.cos(OPEN_LEAF_ROT_Y);
        const sinT = Math.sin(OPEN_LEAF_ROT_Y);
        const nextHitboxes: ProjectedRowHitbox[] = [];

        const activeSlots: Array<{
          leafIndex: number;
          side: 'left' | 'right';
        }> = [
          { leafIndex: nearestLeaf - 1, side: 'left' },
          { leafIndex: nearestLeaf, side: 'right' },
        ];

        for (const slot of activeSlots) {
          const leaf = pagination.leaves[slot.leafIndex];
          const page = slot.side === 'left' ? leaf?.back : leaf?.front;
          if (!page || page.kind !== 'content' || page.entryRegions.length === 0) {
            continue;
          }

          let xLeft: number;
          let xRight: number;
          let zLeft: number;
          let zRight: number;

          if (slot.side === 'right') {
            const leafZ = (totalLeaves - 1 - slot.leafIndex) * LEAF_Z_STEP + 0.0015;
            xLeft = centerX + ROW_HITBOX_U_MIN * BOOK_PAGE_W;
            xRight = centerX + ROW_HITBOX_U_MAX * BOOK_PAGE_W;
            zLeft = leafZ;
            zRight = leafZ;
          } else {
            const leafZ = slot.leafIndex * LEAF_Z_STEP;
            const localXLeft = (1 - ROW_HITBOX_U_MIN) * BOOK_PAGE_W;
            const localXRight = (1 - ROW_HITBOX_U_MAX) * BOOK_PAGE_W;
            xLeft = centerX + localXLeft * cosT - 0.0015 * sinT;
            zLeft = leafZ - localXLeft * sinT - 0.0015 * cosT;
            xRight = centerX + localXRight * cosT - 0.0015 * sinT;
            zRight = leafZ - localXRight * sinT - 0.0015 * cosT;
          }

          for (const region of page.entryRegions) {
            const yTop = (0.5 - region.yNormStart) * BOOK_PAGE_H;
            const yBot = (0.5 - region.yNormEnd) * BOOK_PAGE_H;

            _projTL.set(xLeft, yTop, zLeft);
            _projTR.set(xRight, yTop, zRight);
            _projBL.set(xLeft, yBot, zLeft);
            _projBR.set(xRight, yBot, zRight);

            stage.localToWorld(_projTL).project(camera);
            stage.localToWorld(_projTR).project(camera);
            stage.localToWorld(_projBL).project(camera);
            stage.localToWorld(_projBR).project(camera);

            const minNdcX = Math.min(_projTL.x, _projTR.x, _projBL.x, _projBR.x);
            const maxNdcX = Math.max(_projTL.x, _projTR.x, _projBL.x, _projBR.x);
            const minNdcY = Math.min(_projTL.y, _projTR.y, _projBL.y, _projBR.y);
            const maxNdcY = Math.max(_projTL.y, _projTR.y, _projBL.y, _projBR.y);

            const rawLeft = ((minNdcX + 1) * 0.5) * 100;
            const rawRight = ((maxNdcX + 1) * 0.5) * 100;
            const rawTop = ((1 - maxNdcY) * 0.5) * 100;
            const rawBottom = ((1 - minNdcY) * 0.5) * 100;

            const leftPct = THREE.MathUtils.clamp(rawLeft, 0, 100);
            const topPct = THREE.MathUtils.clamp(rawTop, 0, 100);
            const rightPct = THREE.MathUtils.clamp(rawRight, 0, 100);
            const bottomPct = THREE.MathUtils.clamp(rawBottom, 0, 100);
            const widthPct = Math.max(0, rightPct - leftPct);
            const heightPct = Math.max(0, bottomPct - topPct);

            if (widthPct <= 0.5 || heightPct <= 0.5) {
              continue;
            }

            const itemTitle = itemsById.get(region.entryId)?.title ?? 'Wishlist item';
            nextHitboxes.push({
              key: `${page.pageKey}:${region.entryId}:${region.startLine}`,
              entryId: region.entryId,
              title: itemTitle,
              side: slot.side,
              pageIndex: page.pageIndex,
              pageNumber: page.pageNumber ?? 1,
              startLine: region.startLine,
              endLine: region.endLine,
              yNormStart: region.yNormStart,
              yNormEnd: region.yNormEnd,
              leftPct,
              topPct,
              widthPct,
              heightPct,
            });
          }
        }

        if (haveHitboxesChanged(lastHitboxesRef.current, nextHitboxes)) {
          lastHitboxesRef.current = nextHitboxes;
          onRowHitboxesChange(nextHitboxes);
        }
      }
    } else {
      const closeAlpha = 1 - Math.exp(-8.5 * safeDelta);
      const posAlpha = 1 - Math.exp(-6.5 * safeDelta);

      motion.isDragging = false;
      motion.target = 0;
      motion.velocity = 0;
      motion.progress = THREE.MathUtils.lerp(motion.progress, 0, closeAlpha);
      bookTurnProgressRef.current = motion.progress;

      if (isBookOpenRef.current) {
        isBookOpenRef.current = false;
        setIsBookOpen(false);
      }
      if (settledLeafRef.current !== null) {
        settledLeafRef.current = null;
        setSettledLeafIndex(null);
      }
      if (lastHitboxesRef.current.length > 0) {
        lastHitboxesRef.current = [];
        onRowHitboxesChange([]);
      }

      const aspect = size.width / Math.max(1, size.height);
      syncBookCameraPose(
        camera,
        aspect,
        false,
        null,
        totalLeaves,
        safeDelta
      );

      stage.position.x = 0;
      stage.rotation.x = THREE.MathUtils.lerp(stage.rotation.x, 0.18, posAlpha);

      if (motion.progress < 0.12) {
        stage.position.y = THREE.MathUtils.lerp(
          stage.position.y,
          -4.8,
          posAlpha
        );
        if (stage.position.y < -3.9 && !closeSignaledRef.current) {
          closeSignaledRef.current = true;
          onClosedComplete();
        }
      }
    }
  });

  const handleQuillClick = useCallback(() => {
    const motion = motionRef.current;
    if (motion.didDrag || motion.isDragging || isClosing) {
      return;
    }

    if (focusMode?.type === 'create') {
      onFlipSound();
      onFocusModeChange(null);
      return;
    }

    const slot = pagination.nextBlankSlot;
    const spreadIdx = getSpreadIndexForPage(slot.pageIndex, totalLeaves);
    const maxOpenTarget = Math.max(1, totalLeaves - 1);

    motion.hasUserInteracted = true;
    motion.target = THREE.MathUtils.clamp(spreadIdx + 1, 1, maxOpenTarget);
    onFlipSound();

    onFocusModeChange({
      type: 'create',
      pageIndex: slot.pageIndex,
      pageNumber: slot.pageNumber,
      lineIndex: slot.lineIndex,
      yNorm: slot.yNorm,
    });
  }, [
    motionRef,
    isClosing,
    focusMode,
    pagination.nextBlankSlot,
    totalLeaves,
    onFlipSound,
    onFocusModeChange,
  ]);

  const handleCoverFaceClick = useCallback(
    (leafIndex: number, face: 'front' | 'back') => {
      const motion = motionRef.current;
      if (
        motion.didDrag ||
        motion.isDragging ||
        isClosing ||
        focusMode !== null
      ) {
        return;
      }

      const settled = Math.round(motion.progress);
      if (Math.abs(motion.progress - settled) > 0.2) {
        return;
      }

      if (settled === 0 && leafIndex === 0 && face === 'front') {
        motion.hasUserInteracted = true;
        motion.target = 1;
      } else if (
        settled === totalLeaves &&
        leafIndex === totalLeaves - 1 &&
        face === 'back'
      ) {
        motion.hasUserInteracted = true;
        motion.target = totalLeaves - 1;
      }
    },
    [motionRef, isClosing, focusMode, totalLeaves]
  );

  const handleCoverHover = useCallback(
    (hovered: boolean) => {
      if (motionRef.current.isDragging || focusMode !== null) return;
      document.body.style.cursor = hovered ? 'pointer' : 'auto';
    },
    [motionRef, focusMode]
  );

  return (
    <>
      <ambientLight color="#F5E9D6" intensity={0.65} />
      <directionalLight
        color="#FFF3DF"
        intensity={1.85}
        position={[2.6, 4.2, 5.0]}
        castShadow={!isSoftwareRenderer}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={0.5}
        shadow-camera-far={16}
        shadow-camera-left={-3.2}
        shadow-camera-right={3.2}
        shadow-camera-top={3.2}
        shadow-camera-bottom={-3.2}
        shadow-bias={-0.0006}
      />
      <directionalLight
        color="#D7B482"
        intensity={0.85}
        position={[-3.4, 2.2, -3.2]}
      />
      <pointLight color="#F0D9B5" intensity={0.45} position={[0.4, -1.6, 3.4]} />

      <BookStudioEnvironment resolution={isSoftwareRenderer ? 64 : 128} />

      <group
        ref={stageGroupRef}
        position={[0, -4.6, 0]}
        rotation={[-0.06, 0, 0]}
      >
        <QuillPen3D
          visible={isBookOpen && !isClosing}
          isCreateMode={focusMode?.type === 'create'}
          createTargetPos={quillCreateTargetPos}
          onQuillClick={handleQuillClick}
        />

        <BookMesh3D
          leaves={leafRenderItems}
          settledLeafIndex={settledLeafIndex}
          bookTurnProgressRef={bookTurnProgressRef}
          onCoverFaceClick={handleCoverFaceClick}
          onCoverHover={handleCoverHover}
        />
      </group>
    </>
  );
}

export function Book3DScene(props: Book3DSceneProps) {
  const { focusMode, isClosing, children } = props;
  const [fonts, setFonts] = useState<BookFontSet>(() => resolveBookFonts());
  const [isSoftwareRenderer] = useState<boolean>(() =>
    isSoftwareWebGLRenderer()
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const dragSessionRef = useRef<PointerDragSession | null>(null);
  const clearDidDragTimerRef = useRef<number | null>(null);

  const bookTurnProgressRef = useRef(0);
  const motionRef = useRef<BookMotionRuntime>({
    progress: 0,
    target: 0,
    velocity: 0,
    isDragging: false,
    didDrag: false,
    hasUserInteracted: false,
    totalLeaves: 3,
  });

  const cancelDrag = useCallback(() => {
    const session = dragSessionRef.current;
    dragSessionRef.current = null;
    if (session?.captured) {
      try {
        containerRef.current?.releasePointerCapture(session.pointerId);
      } catch {
        // Ignore if pointer capture is already released.
      }
    }
    motionRef.current.isDragging = false;
    motionRef.current.didDrag = false;
    document.body.style.cursor = 'auto';
  }, []);

  useEffect(() => {
    let cancelled = false;
    void waitForBookFonts().then((resolved) => {
      if (!cancelled) {
        setFonts(resolved);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (clearDidDragTimerRef.current !== null) {
        window.clearTimeout(clearDidDragTimerRef.current);
      }
      cleanupRef.current?.();
      cleanupRef.current = null;
      document.body.style.cursor = 'auto';
    };
  }, []);

  useEffect(() => {
    const getDragSpanPx = () => {
      const width = containerRef.current?.clientWidth ?? window.innerWidth;
      return Math.max(220, Math.min(460, width * 0.42));
    };

    const handleWindowPointerMove = (event: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;

      const motion = motionRef.current;
      const dx = event.clientX - session.startX;

      if (!motion.isDragging && Math.abs(dx) > DRAG_DEADZONE_PX) {
        motion.isDragging = true;
        motion.didDrag = true;
        motion.hasUserInteracted = true;
        motion.velocity = 0;
        document.body.style.cursor = 'grabbing';

        // Defer pointer capture until drag threshold is crossed so child row taps keep pointerup.
        if (!session.captured) {
          try {
            containerRef.current?.setPointerCapture(event.pointerId);
            session.captured = true;
          } catch {
            // Ignore capture failure on unsupported pointers.
          }
        }
      }

      if (!motion.isDragging) return;

      const now = performance.now();
      const dtMs = Math.max(1, now - session.lastTime);
      const instantVelocity = (event.clientX - session.lastX) / dtMs;
      session.velocityX = session.velocityX * 0.45 + instantVelocity * 0.55;
      session.lastX = event.clientX;
      session.lastTime = now;

      const dragSpan = getDragSpanPx();
      const nextProgress = THREE.MathUtils.clamp(
        session.startProgress - dx / dragSpan,
        0,
        motion.totalLeaves
      );
      motion.progress = nextProgress;
      motion.target = nextProgress;
    };

    const handleWindowPointerEnd = (event: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;

      dragSessionRef.current = null;

      if (session.captured) {
        try {
          containerRef.current?.releasePointerCapture(event.pointerId);
        } catch {
          // Ignore if pointer capture is already released.
        }
      }

      const motion = motionRef.current;
      if (!motion.isDragging) {
        return;
      }

      motion.isDragging = false;
      document.body.style.cursor = 'auto';

      const baseLeaf = Math.floor(motion.progress);
      const frac = motion.progress - baseLeaf;
      const velX = session.velocityX;

      let snapTarget: number;
      if (
        velX <= -FLICK_VEL_THRESHOLD ||
        (velX < FLICK_VEL_THRESHOLD && frac >= 0.35)
      ) {
        snapTarget = Math.min(motion.totalLeaves, baseLeaf + 1);
      } else {
        snapTarget = Math.max(0, baseLeaf);
      }

      const dragSpan = getDragSpanPx();
      motion.target = snapTarget;
      motion.velocity = THREE.MathUtils.clamp(
        -velX * (1000 / dragSpan),
        -5.0,
        5.0
      );

      if (clearDidDragTimerRef.current !== null) {
        window.clearTimeout(clearDidDragTimerRef.current);
      }
      clearDidDragTimerRef.current = window.setTimeout(() => {
        motionRef.current.didDrag = false;
        clearDidDragTimerRef.current = null;
      }, 45);
    };

    window.addEventListener('pointermove', handleWindowPointerMove, {
      passive: true,
    });
    window.addEventListener('pointerup', handleWindowPointerEnd, {
      passive: true,
    });
    window.addEventListener('pointercancel', handleWindowPointerEnd, {
      passive: true,
    });

    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerEnd);
      window.removeEventListener('pointercancel', handleWindowPointerEnd);
    };
  }, []);

  const handleContainerPointerDown = (
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    if (focusMode !== null || isClosing) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const motion = motionRef.current;
    motion.didDrag = false;
    dragSessionRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startProgress: motion.progress,
      lastX: event.clientX,
      lastTime: performance.now(),
      velocityX: 0,
      captured: false,
    };
  };

  const handleCreated = useCallback(
    ({
      gl,
      scene,
    }: {
      gl: THREE.WebGLRenderer;
      scene: THREE.Scene;
    }) => {
      const canvas = gl.domElement;
      const onLost = (event: Event) => {
        event.preventDefault();
      };
      canvas.addEventListener('webglcontextlost', onLost);

      cleanupRef.current = () => {
        canvas.removeEventListener('webglcontextlost', onLost);
        scene.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.geometry?.dispose();
            const material = object.material;
            if (Array.isArray(material)) {
              for (const item of material) {
                item.dispose();
              }
            } else if (material) {
              material.dispose();
            }
          }
        });
        gl.renderLists.dispose();
        gl.dispose();
      };
    },
    []
  );

  return (
    <div
      ref={containerRef}
      onPointerDown={handleContainerPointerDown}
      className="relative h-full w-full touch-none"
    >
      <Canvas
        className="h-full w-full touch-none"
        shadows={isSoftwareRenderer ? false : 'percentage'}
        dpr={isSoftwareRenderer ? 0.6 : [1.5, 2]}
        camera={{
          fov: 36,
          near: 0.1,
          far: 40,
          position: [0, 0.04, 5.45],
        }}
        gl={{
          alpha: true,
          antialias: !isSoftwareRenderer,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onCreated={handleCreated}
      >
        <BookStageContent
          items={props.items}
          isLoading={props.isLoading}
          focusMode={props.focusMode}
          isClosing={props.isClosing}
          controllerRef={props.controllerRef}
          onFlipSound={props.onFlipSound}
          onFocusModeChange={props.onFocusModeChange}
          onRowHitboxesChange={props.onRowHitboxesChange}
          onClosedComplete={props.onClosedComplete}
          fonts={fonts}
          isSoftwareRenderer={isSoftwareRenderer}
          motionRef={motionRef}
          bookTurnProgressRef={bookTurnProgressRef}
          cancelDrag={cancelDrag}
        />
      </Canvas>
      {children}
    </div>
  );
}
