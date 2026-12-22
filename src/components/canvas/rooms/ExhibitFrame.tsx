'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { ExhibitItem } from '@/data/rooms.config';
import { audioManager } from '@/lib/audioManager';
import {
  DRACO_DECODER_PATH,
  GALLERY_KIT_GLB,
  configureGltfDecoder,
  extractGalleryKitAssets,
} from '@/lib/gltfLoaderConfig';
import { resolveEffectiveAnisotropy } from '@/lib/pbrTextureRegistry';
import {
  ComputedExhibit,
  EXHIBIT_CENTER_Y,
  ROOM_HEIGHT,
} from '@/lib/roomLayout';
import { CeilingTrackSpotlight } from '@/components/canvas/fixtures/LightFixtures';
import { GlbErrorBoundary } from '@/components/canvas/GlbModelBoundary';
import {
  useZoneActive,
  useZoneEverActivated,
} from '@/components/canvas/VisibilityZone';
import { GalleryWallWash } from '@/components/canvas/shaders/GalleryWallWash';
import { VolumetricLightShaft } from '@/components/canvas/shaders/VolumetricLightShaft';
import { useMuseumStore } from '@/store/useMuseumStore';

configureGltfDecoder();

const loadedImageElementCache = new Map<string, HTMLImageElement>();
const FRAME_PROFILE_WIDTH = 0.08;

interface GalleryDoubleFrameGlbProps {
  frameW: number;
  frameH: number;
  active: boolean;
  raycast: THREE.Object3D['raycast'];
}

function GalleryDoubleFrameGlb({
  frameW,
  frameH,
  active,
  raycast,
}: GalleryDoubleFrameGlbProps) {
  const { scene } = useGLTF(GALLERY_KIT_GLB, DRACO_DECODER_PATH);
  const kit = useMemo(() => extractGalleryKitAssets(scene), [scene]);

  const cx = (frameW + FRAME_PROFILE_WIDTH) / 2;
  const cy = (frameH + FRAME_PROFILE_WIDTH) / 2;

  const edgeTransforms = useMemo<
    ReadonlyArray<{
      key: string;
      position: [number, number, number];
      rotation: [number, number, number];
      scale: [number, number, number];
    }>
  >(
    () => [
      { key: 'top', position: [0, cy, 0], rotation: [0, 0, 0], scale: [frameW, 1, 1] },
      { key: 'bottom', position: [0, -cy, 0], rotation: [0, 0, Math.PI], scale: [frameW, 1, 1] },
      { key: 'right', position: [cx, 0, 0], rotation: [0, 0, -Math.PI / 2], scale: [frameH, 1, 1] },
      { key: 'left', position: [-cx, 0, 0], rotation: [0, 0, Math.PI / 2], scale: [frameH, 1, 1] },
    ],
    [cx, cy, frameW, frameH]
  );

  const cornerTransforms = useMemo<
    ReadonlyArray<{
      key: string;
      position: [number, number, number];
      rotation: [number, number, number];
    }>
  >(
    () => [
      { key: 'tr', position: [cx, cy, 0], rotation: [0, 0, 0] },
      { key: 'br', position: [cx, -cy, 0], rotation: [0, 0, -Math.PI / 2] },
      { key: 'bl', position: [-cx, -cy, 0], rotation: [0, 0, Math.PI] },
      { key: 'tl', position: [-cx, cy, 0], rotation: [0, 0, Math.PI / 2] },
    ],
    [cx, cy]
  );

  return (
    <group name="gallery-double-frame" position={[0, 0, -0.022]}>
      {edgeTransforms.map((edge) => (
        <group
          key={edge.key}
          position={edge.position}
          rotation={edge.rotation}
          scale={edge.scale}
        >
          {kit.frameEdgeBarParts.map((part) => (
            <mesh
              key={part.name}
              geometry={part.geometry}
              material={
                active && part.isBrass && kit.brassHoverMaterial
                  ? kit.brassHoverMaterial
                  : part.material
              }
              castShadow={part.castShadow}
              receiveShadow={part.receiveShadow}
              raycast={raycast}
            />
          ))}
        </group>
      ))}
      {cornerTransforms.map((corner) => (
        <group
          key={corner.key}
          position={corner.position}
          rotation={corner.rotation}
        >
          {kit.frameCornerCapParts.map((part) => (
            <mesh
              key={part.name}
              geometry={part.geometry}
              material={
                active && part.isBrass && kit.brassHoverMaterial
                  ? kit.brassHoverMaterial
                  : part.material
              }
              castShadow={part.castShadow}
              receiveShadow={part.receiveShadow}
              raycast={raycast}
            />
          ))}
        </group>
      ))}
    </group>
  );
}

export interface ExhibitFrameProps {
  exhibit: ExhibitItem;
  layout: ComputedExhibit;
  isInspected: boolean;
  onSelect: (id: string) => void;
  brassMaterial: THREE.MeshStandardMaterial;
  brassHoverMaterial: THREE.MeshStandardMaterial;
  matBoardMaterial: THREE.MeshStandardMaterial;
}

const NOOP_RAYCAST = () => null;

function applyCoverUV(
  texture: THREE.Texture,
  mediaWidth: number,
  mediaHeight: number,
  frameWidth: number,
  frameHeight: number
) {
  if (
    mediaWidth <= 0 ||
    mediaHeight <= 0 ||
    frameWidth <= 0 ||
    frameHeight <= 0
  ) {
    return;
  }

  const mediaAspect = mediaWidth / mediaHeight;
  const frameAspect = frameWidth / frameHeight;

  let repeatX = 1;
  let repeatY = 1;
  let offsetX = 0;
  let offsetY = 0;

  if (mediaAspect > frameAspect) {
    repeatX = frameAspect / mediaAspect;
    offsetX = (1 - repeatX) / 2;
  } else if (mediaAspect < frameAspect) {
    repeatY = mediaAspect / frameAspect;
    offsetY = (1 - repeatY) / 2;
  }

  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.offset.set(offsetX, offsetY);
  texture.needsUpdate = true;
}

export function ExhibitFrame({
  exhibit,
  layout,
  isInspected,
  onSelect,
  brassMaterial,
  brassHoverMaterial,
  matBoardMaterial,
}: ExhibitFrameProps) {
  const isZoneActive = useZoneActive();
  const hasZoneActivated = useZoneEverActivated();
  const isTargetRoom = useMuseumStore(
    (state) => state.targetRoomId === layout.roomId
  );
  const shouldLoadMedia = isZoneActive || hasZoneActivated || isTargetRoom;
  const [hovered, setHovered] = useState(false);
  const [loadedImage, setLoadedImage] = useState<{
    src: string;
    texture: THREE.Texture;
  } | null>(null);
  const [loadedVideo, setLoadedVideo] = useState<{
    src: string;
    texture: THREE.VideoTexture;
  } | null>(null);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);

  const { width: frameW, height: frameH } = layout.dimensions;
  const activeHovered = isZoneActive && hovered;
  const active = isInspected || activeHovered;
  const interactiveRaycast = isZoneActive
    ? THREE.Mesh.prototype.raycast
    : NOOP_RAYCAST;
  const matInset = 0.09;
  const innerW = Math.max(0.4, frameW - matInset * 2);
  const innerH = Math.max(0.4, frameH - matInset * 2);

  const imageSrc =
    exhibit.mediaType === 'image' ? exhibit.src : exhibit.posterUrl;
  const videoSrc = exhibit.mediaType === 'video' ? exhibit.src : undefined;

  useEffect(() => {
    document.body.style.cursor = activeHovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [activeHovered]);

  const cachedImageTexture = useMemo(() => {
    if (!shouldLoadMedia || !imageSrc) return null;
    const img = loadedImageElementCache.get(imageSrc);
    if (!img) return null;
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = resolveEffectiveAnisotropy(8);
    applyCoverUV(
      tex,
      img.naturalWidth || img.width || 1,
      img.naturalHeight || img.height || 1,
      innerW,
      innerH
    );
    return tex;
  }, [shouldLoadMedia, imageSrc, innerW, innerH]);

  useEffect(() => {
    return () => {
      cachedImageTexture?.dispose();
    };
  }, [cachedImageTexture]);

  useEffect(() => {
    if (
      !shouldLoadMedia ||
      !imageSrc ||
      loadedImageElementCache.has(imageSrc)
    ) {
      return;
    }

    let cancelled = false;
    let loadedTexture: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');

    loader.load(
      imageSrc,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = resolveEffectiveAnisotropy(8);
        const img = tex.image as HTMLImageElement | undefined;
        if (img) {
          loadedImageElementCache.set(imageSrc, img);
        }
        applyCoverUV(
          tex,
          img?.naturalWidth || img?.width || 1,
          img?.naturalHeight || img?.height || 1,
          innerW,
          innerH
        );
        loadedTexture = tex;
        setLoadedImage({ src: imageSrc, texture: tex });
      },
      undefined,
      () => {
        if (!cancelled) {
          setLoadedImage(null);
        }
      }
    );

    return () => {
      cancelled = true;
      if (loadedTexture) {
        loadedTexture.dispose();
      }
    };
  }, [shouldLoadMedia, imageSrc, innerW, innerH]);

  useEffect(() => {
    if (!shouldLoadMedia || !videoSrc) {
      videoElementRef.current = null;
      return;
    }

    let cancelled = false;
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.src = videoSrc;
    video.muted = true;
    video.playsInline = true;
    video.loop = true;
    video.preload = 'metadata';

    const tex = new THREE.VideoTexture(video);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;

    videoElementRef.current = video;

    const handleLoadedData = () => {
      if (!cancelled) {
        applyCoverUV(
          tex,
          video.videoWidth || 16,
          video.videoHeight || 9,
          innerW,
          innerH
        );
        setLoadedVideo({ src: videoSrc, texture: tex });
      }
    };

    const handleVisibility = () => {
      if (document.hidden && !video.paused) {
        video.pause();
      }
    };

    video.addEventListener('loadeddata', handleLoadedData);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      video.removeEventListener('loadeddata', handleLoadedData);
      document.removeEventListener('visibilitychange', handleVisibility);
      video.pause();
      video.removeAttribute('src');
      video.load();
      videoElementRef.current = null;
      tex.dispose();
    };
  }, [shouldLoadMedia, videoSrc, innerW, innerH]);

  useEffect(() => {
    const video = videoElementRef.current;
    if (!video) return;
    if (!isZoneActive && !video.paused) {
      video.pause();
    }
  }, [isZoneActive]);

  useFrame(() => {
    const video = videoElementRef.current;
    if (!video) return;

    const shouldPlay = isZoneActive && !document.hidden;
    if (shouldPlay && video.paused) {
      void video.play().catch(() => {
        // Ignore autoplay rejection before user gesture; frame retains poster/fallback.
      });
    } else if (!shouldPlay && !video.paused) {
      video.pause();
    }
  });

  const imageTexture =
    cachedImageTexture ??
    (imageSrc && loadedImage?.src === imageSrc ? loadedImage.texture : null);
  const videoTexture =
    videoSrc && loadedVideo?.src === videoSrc ? loadedVideo.texture : null;

  const activeMediaTexture =
    exhibit.mediaType === 'video' ? videoTexture ?? imageTexture : imageTexture;

  const placeholderCanvasMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: hovered ? '#1C1A17' : '#141311',
        roughness: 0.88,
        metalness: 0.04,
      }),
    [hovered]
  );

  const mediaMaterial = useMemo(
    () =>
      activeMediaTexture
        ? new THREE.MeshStandardMaterial({
            map: activeMediaTexture,
            roughness: 0.55,
            metalness: 0.02,
          })
        : null,
    [activeMediaTexture]
  );

  useEffect(() => {
    return () => {
      placeholderCanvasMaterial.dispose();
    };
  }, [placeholderCanvasMaterial]);

  useEffect(() => {
    return () => {
      mediaMaterial?.dispose();
    };
  }, [mediaMaterial]);

  const ceilingLocalY = ROOM_HEIGHT - EXHIBIT_CENTER_Y;
  const floorLocalY = -EXHIBIT_CENTER_Y;
  const spotLocalZ = 1.35;
  const stemLength = 0.24;
  const pivotLocalY = ceilingLocalY - stemLength;
  const aimDist = Math.hypot(pivotLocalY, spotLocalZ);
  const shaftPitchX = Math.atan2(spotLocalZ, pivotLocalY);
  const shaftHeight = 3.25;
  const nozzleOffset = 0.125;
  const distToShaftMid = nozzleOffset + shaftHeight / 2;
  const shaftCenter: [number, number, number] = [
    0,
    pivotLocalY - distToShaftMid * (pivotLocalY / aimDist),
    spotLocalZ - distToShaftMid * (spotLocalZ / aimDist),
  ];

  const currentBrassMaterial = active ? brassHoverMaterial : brassMaterial;
  const statusLabel =
    exhibit.mediaType === 'video'
      ? 'VIDEO ARCHIVE — AWAITING FOOTAGE'
      : 'IMAGE ARCHIVE — AWAITING MEMORY';

  const proceduralFrame = (
    <mesh
      position={[0, 0, -0.021]}
      castShadow
      receiveShadow
      raycast={interactiveRaycast}
      material={currentBrassMaterial}
    >
      <boxGeometry args={[frameW + 0.16, frameH + 0.16, 0.07]} />
    </mesh>
  );

  return (
    <group
      name={exhibit.id}
      position={layout.position}
      rotation={layout.rotation}
      onClick={(e) => {
        if (!isZoneActive) return;
        e.stopPropagation();
        audioManager.playArchitecturalClickFoley();
        onSelect(exhibit.id);
      }}
      onPointerOver={(e) => {
        if (!isZoneActive) return;
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {/* Brushed Muted Brass Double-Step Profile Frame */}
      <GlbErrorBoundary fallback={proceduralFrame}>
        <Suspense fallback={proceduralFrame}>
          <GalleryDoubleFrameGlb
            frameW={frameW}
            frameH={frameH}
            active={active}
            raycast={interactiveRaycast}
          />
        </Suspense>
      </GlbErrorBoundary>

      {/* Thin Passe-Partout / Mat Board (#EAE6DF) recessed behind inner lip */}
      <mesh
        position={[0, 0, 0.016]}
        raycast={interactiveRaycast}
        material={matBoardMaterial}
      >
        <planeGeometry args={[frameW + 0.008, frameH + 0.008]} />
      </mesh>

      {/* Inner Canvas / Media Surface */}
      {mediaMaterial ? (
        <mesh
          position={[0, 0, 0.02]}
          raycast={interactiveRaycast}
          material={mediaMaterial}
        >
          <planeGeometry args={[innerW, innerH]} />
        </mesh>
      ) : (
        <group position={[0, 0, 0.02]}>
          <mesh
            raycast={interactiveRaycast}
            material={placeholderCanvasMaterial}
          >
            <planeGeometry args={[innerW, innerH]} />
          </mesh>

          {/* Editorial Hairline Border Inside Canvas */}
          <mesh
            position={[0, innerH * 0.42, 0.003]}
            raycast={NOOP_RAYCAST}
            material={currentBrassMaterial}
          >
            <boxGeometry args={[innerW * 0.72, 0.006, 0.002]} />
          </mesh>
          <mesh
            position={[0, -innerH * 0.42, 0.003]}
            raycast={NOOP_RAYCAST}
            material={currentBrassMaterial}
          >
            <boxGeometry args={[innerW * 0.72, 0.006, 0.002]} />
          </mesh>

          {/* Minimalist Wireframe Play Silhouette for Video Slots */}
          {exhibit.mediaType === 'video' && (
            <group position={[0, 0.24, 0.004]}>
              <mesh
                position={[-0.08, 0, 0]}
                raycast={NOOP_RAYCAST}
                material={currentBrassMaterial}
              >
                <boxGeometry args={[0.01, 0.18, 0.002]} />
              </mesh>
              <mesh
                position={[0, 0.045, 0]}
                rotation={[0, 0, -Math.PI / 6]}
                raycast={NOOP_RAYCAST}
                material={currentBrassMaterial}
              >
                <boxGeometry args={[0.18, 0.01, 0.002]} />
              </mesh>
              <mesh
                position={[0, -0.045, 0]}
                rotation={[0, 0, Math.PI / 6]}
                raycast={NOOP_RAYCAST}
                material={currentBrassMaterial}
              >
                <boxGeometry args={[0.18, 0.01, 0.002]} />
              </mesh>
            </group>
          )}

          <Text
            raycast={NOOP_RAYCAST}
            sdfGlyphSize={64}
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, exhibit.mediaType === 'video' ? 0.04 : 0.14, 0.005]}
            fontSize={0.056}
            color="#A68A64"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.16}
          >
            {`${exhibit.code} / ${exhibit.aspectRatio}`}
          </Text>

          <Text
            raycast={NOOP_RAYCAST}
            sdfGlyphSize={64}
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, -0.09, 0.005]}
            fontSize={0.07}
            color="#F4F2EE"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.08}
            maxWidth={innerW - 0.24}
            textAlign="center"
          >
            {exhibit.title}
          </Text>

          <Text
            raycast={NOOP_RAYCAST}
            sdfGlyphSize={64}
            font="/fonts/jetbrains-mono-latin-400.woff"
            position={[0, -0.28, 0.005]}
            fontSize={0.04}
            color="#8F877B"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.12}
            maxWidth={innerW - 0.2}
            textAlign="center"
          >
            {statusLabel}
          </Text>
        </group>
      )}

      {/* Physical Ceiling Track Spotlight Aimed Directly at Frame Center */}
      <CeilingTrackSpotlight
        position={[0, ceilingLocalY, spotLocalZ]}
        targetPosition={[0, 0, 0]}
        trackAxis="x"
        stemLength={stemLength}
        active={isZoneActive}
        name={`spotlight-${exhibit.id}`}
      />

      {/* Volumetric Spotlight Cone Starting at Nozzle Lens */}
      <VolumetricLightShaft
        variant="spotlight"
        position={shaftCenter}
        rotation={[shaftPitchX, 0, 0]}
        topRadius={0.055}
        bottomRadius={Math.max(0.95, frameW * 0.54)}
        height={shaftHeight}
        opacity={active ? 0.125 : 0.085}
        active={isZoneActive}
      />

      {/* Gallery Plaster Wall-Wash Scallop Behind/Above Frame */}
      <GalleryWallWash
        variant="scallop"
        position={[0, 0.58, -0.06]}
        size={[Math.max(3.6, frameW + 2.0), 4.55]}
        opacity={active ? 0.24 : 0.17}
        active={isZoneActive}
        name={`wall-wash-${exhibit.id}`}
      />

      {/* Soft Oval Floor Reflection Pool Below Exhibit Bay */}
      <GalleryWallWash
        variant="floor-pool"
        shape="oval"
        position={[0, floorLocalY + 0.012, 0.95]}
        size={[Math.max(2.6, frameW + 0.9), 2.2]}
        opacity={active ? 0.11 : 0.075}
        active={isZoneActive}
        name={`floor-pool-${exhibit.id}`}
      />

      {/* Calibrated Motivated Exhibit Accent Light */}
      <pointLight
        position={[0, 1.55, 0.95]}
        intensity={isZoneActive ? (active ? 6.2 : 4.6) : 0}
        distance={6.2}
        decay={2}
        color="#F3D9B2"
      />
    </group>
  );
}
