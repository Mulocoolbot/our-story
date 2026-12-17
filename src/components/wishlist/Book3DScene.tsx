'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdaptiveDpr } from '@react-three/drei';
import * as THREE from 'three';
import type { WishlistItem } from '@/data/wishlist.config';
import {
  ENTRIES_PER_PAGE,
  createFrontCoverTexture,
  createPageTexture,
  hitTestPageUV,
  resolveBookFonts,
  waitForBookFonts,
  type BookFontSet,
} from '@/lib/bookPageTextures';
import {
  BOOK_BLOCK_T,
  BOOK_COVER_W,
  BOOK_PAGE_H,
  BOOK_PAGE_W,
  BookMesh3D,
  type PageFlipRuntimeState,
} from '@/components/wishlist/BookMesh3D';
import { QuillPen3D } from '@/components/wishlist/QuillPen3D';

export interface WritingScreenRect {
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
}

export interface Book3DController {
  flipPage: (direction: 'next' | 'prev') => void;
  jumpToSpread: (targetCursor: number) => void;
}

interface Book3DSceneProps {
  items: readonly WishlistItem[];
  isLoading: boolean;
  isWritingMode: boolean;
  isClosing: boolean;
  pendingDeleteId: string | null;
  controllerRef: MutableRefObject<Book3DController | null>;
  onFlipSound: () => void;
  onExitWritingForFlip: () => void;
  onToggleItemStatus: (item: WishlistItem) => void;
  onDeleteItemClick: (item: WishlistItem) => void;
  onToggleWritingMode: () => void;
  onClosedComplete: () => void;
  onWritingRectChange: (rect: WritingScreenRect | null) => void;
}

const OPEN_COVER_ANGLE = -Math.PI * 0.96;
const COVER_HOLD_SECONDS = 0.45;
const FLIP_DURATION_SECONDS = 0.56;

const _projMin = new THREE.Vector3();
const _projMax = new THREE.Vector3();

function syncBookCameraPose(
  camera: THREE.Camera,
  aspect: number,
  isCoverOpen: boolean,
  isWritingMode: boolean,
  safeDelta: number
) {
  let targetZ = 5.45;
  let targetX = 0;
  const targetY = 0.04;

  const isNarrow = aspect < 0.85;
  if (!isCoverOpen) {
    targetZ = isNarrow ? Math.max(6.4, 1.1 / Math.max(0.28, aspect * 0.325)) : 4.65;
    targetX = 0;
  } else if (isWritingMode) {
    targetX = isNarrow ? 0.92 : 0.48;
    targetZ = isNarrow ? Math.max(6.2, 1.02 / Math.max(0.28, aspect * 0.325)) : 4.55;
  } else {
    targetX = 0;
    targetZ = isNarrow ? Math.max(7.2, 2.04 / Math.max(0.28, aspect * 0.325)) : 5.35;
  }

  const alpha = 1 - Math.exp(-5.5 * safeDelta);
  camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, alpha);
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, alpha);
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, alpha);
  camera.lookAt(camera.position.x * 0.85, -0.02, 0);
}

function advanceFlipProgress(
  flip: PageFlipRuntimeState,
  step: number,
  onComplete: (direction: 'next' | 'prev') => void
) {
  if (!flip.active) return;

  if (flip.direction === 'next') {
    flip.progress = Math.min(1, flip.progress + step);
    if (flip.progress >= 1) {
      flip.active = false;
      onComplete('next');
    }
  } else {
    flip.progress = Math.max(0, flip.progress - step);
    if (flip.progress <= 0) {
      flip.active = false;
      onComplete('prev');
    }
  }
}

interface BookStageContentProps extends Book3DSceneProps {
  fonts: BookFontSet;
}

function BookStageContent({
  items,
  isLoading,
  isWritingMode,
  isClosing,
  pendingDeleteId,
  controllerRef,
  fonts,
  onFlipSound,
  onExitWritingForFlip,
  onToggleItemStatus,
  onDeleteItemClick,
  onToggleWritingMode,
  onClosedComplete,
  onWritingRectChange,
}: BookStageContentProps) {
  const { camera, size } = useThree();
  const stageGroupRef = useRef<THREE.Group>(null);
  const coverAngleRef = useRef(0);
  const flipStateRef = useRef<PageFlipRuntimeState>({
    active: false,
    direction: 'next',
    progress: 0,
  });

  const [isCoverOpen, setIsCoverOpen] = useState(false);
  const [spreadCursor, setSpreadCursor] = useState(0);
  const [flipTextures, setFlipTextures] = useState<{
    front: THREE.CanvasTexture | null;
    back: THREE.CanvasTexture | null;
  }>({ front: null, back: null });

  const openTimerRef = useRef(0);
  const closeSignaledRef = useRef(false);
  const pendingFlipTargetRef = useRef<number | null>(null);
  const lastRectReportRef = useRef('');

  const totalPages = Math.max(
    1,
    Math.ceil(items.length / ENTRIES_PER_PAGE)
  );
  const maxSpreadCursor = useMemo(
    () => Math.max(0, Math.floor((totalPages - 1) / 2) * 2),
    [totalPages]
  );
  const safeCursor = Math.min(spreadCursor, maxSpreadCursor);

  const frontCoverTexture = useMemo(
    () => createFrontCoverTexture(fonts),
    [fonts]
  );

  const leftItems = useMemo(
    () =>
      items.slice(
        safeCursor * ENTRIES_PER_PAGE,
        (safeCursor + 1) * ENTRIES_PER_PAGE
      ),
    [items, safeCursor]
  );

  const rightItems = useMemo(
    () =>
      items.slice(
        (safeCursor + 1) * ENTRIES_PER_PAGE,
        (safeCursor + 2) * ENTRIES_PER_PAGE
      ),
    [items, safeCursor]
  );

  const leftPageTexture = useMemo(
    () =>
      createPageTexture({
        side: 'left',
        pageNumber: safeCursor + 1,
        items: leftItems,
        fonts,
        isLoading,
        pendingDeleteId,
      }),
    [safeCursor, leftItems, fonts, isLoading, pendingDeleteId]
  );

  const rightPageTexture = useMemo(
    () =>
      createPageTexture({
        side: 'right',
        pageNumber: safeCursor + 2,
        items: rightItems,
        fonts,
        isWritingBlank: isWritingMode,
        isLoading,
        pendingDeleteId,
      }),
    [safeCursor, rightItems, fonts, isWritingMode, isLoading, pendingDeleteId]
  );

  const turnFrontTexture = flipTextures.front ?? rightPageTexture;
  const turnBackTexture = flipTextures.back ?? leftPageTexture;

  useEffect(() => {
    return () => frontCoverTexture.dispose();
  }, [frontCoverTexture]);

  useEffect(() => {
    return () => leftPageTexture.dispose();
  }, [leftPageTexture]);

  useEffect(() => {
    return () => rightPageTexture.dispose();
  }, [rightPageTexture]);

  useEffect(() => {
    return () => {
      flipTextures.front?.dispose();
      flipTextures.back?.dispose();
    };
  }, [flipTextures]);

  const startFlip = useCallback(
    (direction: 'next' | 'prev') => {
      if (!isCoverOpen || isClosing || flipStateRef.current.active) {
        return;
      }

      if (direction === 'next') {
        const nextCursor = safeCursor + 2;
        if (nextCursor > maxSpreadCursor) return;

        onFlipSound();
        onExitWritingForFlip();

        const outRightItems = items.slice(
          (safeCursor + 1) * ENTRIES_PER_PAGE,
          (safeCursor + 2) * ENTRIES_PER_PAGE
        );
        const inLeftItems = items.slice(
          nextCursor * ENTRIES_PER_PAGE,
          (nextCursor + 1) * ENTRIES_PER_PAGE
        );

        const snapFront = createPageTexture({
          side: 'right',
          pageNumber: safeCursor + 2,
          items: outRightItems,
          fonts,
          isLoading,
          pendingDeleteId,
        });
        const snapBack = createPageTexture({
          side: 'left',
          pageNumber: nextCursor + 1,
          items: inLeftItems,
          fonts,
          isLoading,
          pendingDeleteId,
        });
        snapBack.wrapS = THREE.RepeatWrapping;
        snapBack.repeat.set(-1, 1);
        snapBack.offset.set(1, 0);
        snapBack.needsUpdate = true;

        setFlipTextures({ front: snapFront, back: snapBack });
        setSpreadCursor(nextCursor);
        pendingFlipTargetRef.current = nextCursor;
        flipStateRef.current = { active: true, direction: 'next', progress: 0 };
      } else {
        const prevCursor = safeCursor - 2;
        if (prevCursor < 0) return;

        onFlipSound();
        onExitWritingForFlip();

        const outLeftItems = items.slice(
          safeCursor * ENTRIES_PER_PAGE,
          (safeCursor + 1) * ENTRIES_PER_PAGE
        );
        const inRightItems = items.slice(
          (prevCursor + 1) * ENTRIES_PER_PAGE,
          (prevCursor + 2) * ENTRIES_PER_PAGE
        );

        const snapFront = createPageTexture({
          side: 'right',
          pageNumber: prevCursor + 2,
          items: inRightItems,
          fonts,
          isLoading,
          pendingDeleteId,
        });
        const snapBack = createPageTexture({
          side: 'left',
          pageNumber: safeCursor + 1,
          items: outLeftItems,
          fonts,
          isLoading,
          pendingDeleteId,
        });
        snapBack.wrapS = THREE.RepeatWrapping;
        snapBack.repeat.set(-1, 1);
        snapBack.offset.set(1, 0);
        snapBack.needsUpdate = true;

        setFlipTextures({ front: snapFront, back: snapBack });
        pendingFlipTargetRef.current = prevCursor;
        flipStateRef.current = { active: true, direction: 'prev', progress: 1 };
      }
    },
    [
      isCoverOpen,
      isClosing,
      safeCursor,
      maxSpreadCursor,
      items,
      fonts,
      isLoading,
      pendingDeleteId,
      onFlipSound,
      onExitWritingForFlip,
    ]
  );

  useEffect(() => {
    controllerRef.current = {
      flipPage: startFlip,
      jumpToSpread: (targetCursor: number) => {
        setSpreadCursor(Math.max(0, targetCursor));
      },
    };
    return () => {
      controllerRef.current = null;
    };
  }, [controllerRef, startFlip]);

  useFrame((_, delta) => {
    const safeDelta = Math.min(delta, 0.1);
    const stage = stageGroupRef.current;
    if (!stage) return;

    const aspect = size.width / Math.max(1, size.height);
    syncBookCameraPose(camera, aspect, isCoverOpen, isWritingMode, safeDelta);

    if (!isClosing) {
      openTimerRef.current += safeDelta;
      if (!isCoverOpen && openTimerRef.current >= COVER_HOLD_SECONDS) {
        setIsCoverOpen(true);
      }

      const targetCoverAngle = isCoverOpen ? OPEN_COVER_ANGLE : 0;
      const targetStageX = isCoverOpen ? 0 : -BOOK_COVER_W * 0.5;
      const targetStageRotX = isCoverOpen ? -0.14 : -0.06;

      const posAlpha = 1 - Math.exp(-6.2 * safeDelta);
      const coverAlpha = 1 - Math.exp(-5.0 * safeDelta);

      stage.position.x = THREE.MathUtils.lerp(
        stage.position.x,
        targetStageX,
        posAlpha
      );
      stage.position.y = THREE.MathUtils.lerp(stage.position.y, 0, posAlpha);
      stage.rotation.x = THREE.MathUtils.lerp(
        stage.rotation.x,
        targetStageRotX,
        posAlpha
      );
      coverAngleRef.current = THREE.MathUtils.lerp(
        coverAngleRef.current,
        targetCoverAngle,
        coverAlpha
      );
    } else {
      const coverAlpha = 1 - Math.exp(-8.5 * safeDelta);
      const posAlpha = 1 - Math.exp(-6.5 * safeDelta);

      coverAngleRef.current = THREE.MathUtils.lerp(
        coverAngleRef.current,
        0,
        coverAlpha
      );
      stage.position.x = THREE.MathUtils.lerp(
        stage.position.x,
        -BOOK_COVER_W * 0.5,
        posAlpha
      );
      stage.rotation.x = THREE.MathUtils.lerp(
        stage.rotation.x,
        0.18,
        posAlpha
      );

      if (Math.abs(coverAngleRef.current) < 0.14) {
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

    advanceFlipProgress(
      flipStateRef.current,
      safeDelta / FLIP_DURATION_SECONDS,
      (direction) => {
        const target = pendingFlipTargetRef.current;
        pendingFlipTargetRef.current = null;
        if (direction === 'prev' && target !== null) {
          setSpreadCursor(target);
        }
        setFlipTextures({ front: null, back: null });
      }
    );

    if (isWritingMode && isCoverOpen && !isClosing) {
      const worldZ = BOOK_BLOCK_T * 0.5 + 0.015;
      _projMin.set(0.14, BOOK_PAGE_H * 0.38, worldZ);
      _projMax.set(BOOK_PAGE_W - 0.1, -BOOK_PAGE_H * 0.43, worldZ);
      stage.localToWorld(_projMin);
      stage.localToWorld(_projMax);
      _projMin.project(camera);
      _projMax.project(camera);

      const leftPct = (_projMin.x + 1) * 0.5 * 100;
      const rightPct = (_projMax.x + 1) * 0.5 * 100;
      const topPct = (1 - _projMin.y) * 0.5 * 100;
      const bottomPct = (1 - _projMax.y) * 0.5 * 100;

      const widthPct = Math.max(12, rightPct - leftPct);
      const heightPct = Math.max(18, bottomPct - topPct);
      const signature = `${leftPct.toFixed(1)},${topPct.toFixed(1)},${widthPct.toFixed(1)},${heightPct.toFixed(1)}`;

      if (signature !== lastRectReportRef.current) {
        lastRectReportRef.current = signature;
        onWritingRectChange({ leftPct, topPct, widthPct, heightPct });
      }
    } else if (lastRectReportRef.current !== '') {
      lastRectReportRef.current = '';
      onWritingRectChange(null);
    }
  });

  const handleLeftPageClick = (u: number, v: number) => {
    const hit = hitTestPageUV(u, v, leftItems);
    if (hit.kind === 'toggle') {
      onToggleItemStatus(hit.item);
    } else if (hit.kind === 'delete') {
      onDeleteItemClick(hit.item);
    } else {
      startFlip('prev');
    }
  };

  const handleRightPageClick = (u: number, v: number) => {
    if (isWritingMode) return;
    const hit = hitTestPageUV(u, v, rightItems);
    if (hit.kind === 'toggle') {
      onToggleItemStatus(hit.item);
    } else if (hit.kind === 'delete') {
      onDeleteItemClick(hit.item);
    } else {
      startFlip('next');
    }
  };

  const handlePageHover = (side: 'left' | 'right' | null) => {
    if (!side || !isCoverOpen || (side === 'right' && isWritingMode)) {
      document.body.style.cursor = 'auto';
      return;
    }
    document.body.style.cursor = 'pointer';
  };

  return (
    <>
      <AdaptiveDpr pixelated />

      <ambientLight color="#F5E9D6" intensity={0.65} />
      <directionalLight
        color="#FFF3DF"
        intensity={1.85}
        position={[2.6, 4.2, 5.0]}
        castShadow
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

      <group
        ref={stageGroupRef}
        position={[-BOOK_COVER_W * 0.5, -4.6, 0]}
        rotation={[-0.06, 0, 0]}
      >
        <QuillPen3D
          visible={isCoverOpen && !isClosing}
          isWritingMode={isWritingMode}
          onToggleWritingMode={onToggleWritingMode}
        />

        <BookMesh3D
          frontCoverTexture={frontCoverTexture}
          leftPageTexture={leftPageTexture}
          rightPageTexture={rightPageTexture}
          turnFrontTexture={turnFrontTexture}
          turnBackTexture={turnBackTexture}
          coverAngleRef={coverAngleRef}
          flipStateRef={flipStateRef}
          isCoverOpen={isCoverOpen}
          onCoverClick={() => setIsCoverOpen(true)}
          onLeftPageClick={handleLeftPageClick}
          onRightPageClick={handleRightPageClick}
          onPageHover={handlePageHover}
        />
      </group>
    </>
  );
}

export function Book3DScene(props: Book3DSceneProps) {
  const [fonts, setFonts] = useState<BookFontSet>(() => resolveBookFonts());
  const cleanupRef = useRef<(() => void) | null>(null);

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
      cleanupRef.current?.();
      cleanupRef.current = null;
      document.body.style.cursor = 'auto';
    };
  }, []);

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
    <Canvas
      className="h-full w-full touch-none"
      shadows="percentage"
      dpr={[1, 1.5]}
      camera={{
        fov: 36,
        near: 0.1,
        far: 40,
        position: [0, 0.04, 5.45],
      }}
      gl={{
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
      }}
      onCreated={handleCreated}
    >
      <BookStageContent {...props} fonts={fonts} />
    </Canvas>
  );
}
