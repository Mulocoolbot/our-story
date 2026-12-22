import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import {
  applyPhotorealisticPbrToMaterial,
  resolveEffectiveAnisotropy,
  resolveMinFilter,
  type PbrMaterialPreset,
} from '@/lib/pbrTextureRegistry';

export const DRACO_DECODER_PATH = '/draco/';
export const MUSEUM_EXTERIOR_GLB = '/models/museum-exterior.glb';
export const LOBBY_HUB_GLB = '/models/lobby-hub.glb';
export const GALLERY_KIT_GLB = '/models/gallery-kit.glb';
export const MUSEUM_MODEL_PATHS = [
  MUSEUM_EXTERIOR_GLB,
  LOBBY_HUB_GLB,
  GALLERY_KIT_GLB,
] as const;

const GLB_MATERIAL_PRESETS: Record<string, PbrMaterialPreset> = {
  mat_dark_travertine: 'stone',
  mat_warm_plaster: 'plaster',
  mat_muted_brass: 'brass',
  mat_stone_bench: 'bench',
};

export interface SharedKitMeshPart {
  name: string;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  materialName: string;
  isEmissive: boolean;
  isBrass: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
}

export interface GalleryKitAssets {
  pillarParts: readonly SharedKitMeshPart[];
  frameEdgeBarParts: readonly SharedKitMeshPart[];
  frameCornerCapParts: readonly SharedKitMeshPart[];
  spotlightMountParts: readonly SharedKitMeshPart[];
  spotlightHeadParts: readonly SharedKitMeshPart[];
  plaqueMountParts: readonly SharedKitMeshPart[];
  nodes: {
    GalleryBayPillar: THREE.Object3D;
    GalleryDoubleFrame: THREE.Object3D;
    FrameEdgeBar: THREE.Object3D;
    FrameCornerCap: THREE.Object3D;
    TrackSpotlightFixture: THREE.Object3D;
    TrackSpotlightMount: THREE.Object3D;
    TrackSpotlightHead: THREE.Object3D;
    GalleryPlaqueMount: THREE.Object3D;
  };
  brassHoverMaterial: THREE.MeshStandardMaterial | null;
  spotlightLensLitMaterial: THREE.MeshStandardMaterial | null;
  spotlightLensUnlitMaterial: THREE.MeshStandardMaterial | null;
}

const galleryKitCache = new WeakMap<THREE.Object3D, GalleryKitAssets>();

let isDecoderConfigured = false;
let areModelsPreloaded = false;

export function configureGltfDecoder(): void {
  if (isDecoderConfigured) {
    return;
  }
  useGLTF.setDecoderPath(DRACO_DECODER_PATH);
  isDecoderConfigured = true;
}

configureGltfDecoder();

export function preloadMuseumModels(): void {
  if (typeof window === 'undefined' || areModelsPreloaded) {
    return;
  }
  configureGltfDecoder();
  for (const modelPath of MUSEUM_MODEL_PATHS) {
    useGLTF.preload(modelPath, DRACO_DECODER_PATH);
  }
  areModelsPreloaded = true;
}

function isEmissiveMaterial(material: THREE.Material): boolean {
  return material.name === 'mat_cove_emissive';
}

function sharpenMaterialTextures(material: THREE.MeshStandardMaterial): void {
  const effectiveAniso = resolveEffectiveAnisotropy(8);
  const effectiveMinFilter = resolveMinFilter();
  const maps = [
    material.map,
    material.normalMap,
    material.roughnessMap,
    material.aoMap,
  ];
  for (const tex of maps) {
    if (!tex) continue;
    tex.anisotropy = effectiveAniso;
    tex.minFilter = effectiveMinFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
  }
}

function applyPbrToGlbMaterial(material: THREE.Material): void {
  if (!(material instanceof THREE.MeshStandardMaterial)) {
    return;
  }

  if (material.name === 'mat_cove_emissive') {
    material.toneMapped = false;
    material.needsUpdate = true;
    return;
  }

  const preset = GLB_MATERIAL_PRESETS[material.name];
  if (!preset) {
    if (material.name === 'mat_matte_charcoal') {
      material.envMapIntensity = 0.55;
    }
    if (material.aoMap) {
      material.aoMap.channel = 1;
      material.aoMapIntensity = 0.85;
    }
    sharpenMaterialTextures(material);
    return;
  }

  if (preset === 'brass') {
    applyPhotorealisticPbrToMaterial(material, 'brass', {
      anisotropy: 8,
      envMapIntensity: 1.45,
      aoMapIntensity: 0.85,
    });
    sharpenMaterialTextures(material);
    return;
  }

  applyPhotorealisticPbrToMaterial(material, preset, {
    anisotropy: 8,
    aoMapIntensity: 0.85,
  });
  sharpenMaterialTextures(material);
}

export interface PrepareGlbOptions {
  castShadow?: boolean;
}

export function prepareClonedGlbScene(
  source: THREE.Object3D,
  options: PrepareGlbOptions = {}
): THREE.Object3D {
  const cloned = source.clone(true);
  const allowCastShadow = options.castShadow ?? true;

  cloned.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) {
      return;
    }

    const geometry = node.geometry.clone();
    if (!geometry.attributes.uv1 && geometry.attributes.uv) {
      geometry.setAttribute('uv1', geometry.attributes.uv);
    }
    node.geometry = geometry;

    if (Array.isArray(node.material)) {
      node.material = node.material.map((mat) => mat.clone());
    } else if (node.material) {
      node.material = node.material.clone();
    }

    const materialList = Array.isArray(node.material)
      ? node.material
      : node.material
        ? [node.material]
        : [];

    for (const mat of materialList) {
      applyPbrToGlbMaterial(mat);
    }

    const isEmissive =
      node.name.includes('Emissive') || materialList.some(isEmissiveMaterial);

    node.castShadow = allowCastShadow && !isEmissive;
    node.receiveShadow = !isEmissive;
  });

  return cloned;
}

export function disposeClonedGlbScene(cloned: THREE.Object3D): void {
  cloned.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) {
      return;
    }
    node.geometry?.dispose();
    if (Array.isArray(node.material)) {
      for (const mat of node.material) {
        mat.dispose();
      }
    } else {
      node.material?.dispose();
    }
  });
}

function requireKitNode(
  root: THREE.Object3D,
  name: string
): THREE.Object3D {
  const node = root.getObjectByName(name);
  if (!node) {
    throw new Error(`[gallery-kit] Missing required node "${name}" in GLB.`);
  }
  return node;
}

function collectSharedMeshParts(
  root: THREE.Object3D,
  allowCastShadow: boolean
): readonly SharedKitMeshPart[] {
  const parts: SharedKitMeshPart[] = [];
  let index = 0;

  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) {
      return;
    }

    const material = node.material;
    if (!(material instanceof THREE.MeshStandardMaterial)) {
      return;
    }

    const materialName = material.name;
    const isEmissive = isEmissiveMaterial(material);
    const isBrass = materialName === 'mat_muted_brass';

    parts.push({
      name: node.name || `${root.name}-part-${index}`,
      geometry: node.geometry,
      material,
      materialName,
      isEmissive,
      isBrass,
      castShadow: allowCastShadow && !isEmissive,
      receiveShadow: !isEmissive,
    });
    index += 1;
  });

  return parts;
}

export function extractGalleryKitAssets(
  sourceScene: THREE.Object3D
): GalleryKitAssets {
  const cached = galleryKitCache.get(sourceScene);
  if (cached) {
    return cached;
  }

  const masterClone = sourceScene.clone(true);
  const materialCache = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  let preparedBrass: THREE.MeshStandardMaterial | null = null;
  let preparedEmissive: THREE.MeshStandardMaterial | null = null;

  const getPreparedMaterial = (
    rawMat: THREE.Material
  ): THREE.MeshStandardMaterial | THREE.Material => {
    const existing = materialCache.get(rawMat);
    if (existing) {
      return existing;
    }
    if (!(rawMat instanceof THREE.MeshStandardMaterial)) {
      return rawMat;
    }

    const clonedMat = rawMat.clone();
    applyPbrToGlbMaterial(clonedMat);
    materialCache.set(rawMat, clonedMat);

    if (clonedMat.name === 'mat_muted_brass') {
      preparedBrass = clonedMat;
    } else if (clonedMat.name === 'mat_cove_emissive') {
      preparedEmissive = clonedMat;
    }

    return clonedMat;
  };

  masterClone.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) {
      return;
    }

    const geometry = node.geometry.clone();
    if (!geometry.attributes.uv1 && geometry.attributes.uv) {
      geometry.setAttribute('uv1', geometry.attributes.uv);
    }
    node.geometry = geometry;

    if (Array.isArray(node.material)) {
      node.material = node.material.map(getPreparedMaterial);
    } else if (node.material) {
      node.material = getPreparedMaterial(node.material);
    }
  });

  const nodes = {
    GalleryBayPillar: requireKitNode(masterClone, 'GalleryBayPillar'),
    GalleryDoubleFrame: requireKitNode(masterClone, 'GalleryDoubleFrame'),
    FrameEdgeBar: requireKitNode(masterClone, 'FrameEdgeBar'),
    FrameCornerCap: requireKitNode(masterClone, 'FrameCornerCap'),
    TrackSpotlightFixture: requireKitNode(masterClone, 'TrackSpotlightFixture'),
    TrackSpotlightMount: requireKitNode(masterClone, 'TrackSpotlightMount'),
    TrackSpotlightHead: requireKitNode(masterClone, 'TrackSpotlightHead'),
    GalleryPlaqueMount: requireKitNode(masterClone, 'GalleryPlaqueMount'),
  };

  const baseBrass = preparedBrass as THREE.MeshStandardMaterial | null;
  let brassHoverMaterial: THREE.MeshStandardMaterial | null = null;
  if (baseBrass) {
    brassHoverMaterial = baseBrass.clone();
    brassHoverMaterial.name = 'mat_muted_brass_hover';
    brassHoverMaterial.color.set('#C2A478');
    brassHoverMaterial.roughness = 0.25;
    brassHoverMaterial.metalness = 0.86;
    brassHoverMaterial.envMapIntensity = 1.55;
    brassHoverMaterial.needsUpdate = true;
  }

  const baseEmissive = preparedEmissive as THREE.MeshStandardMaterial | null;
  const createLensVariant = (
    name: string,
    color: string,
    emissiveIntensity: number
  ): THREE.MeshStandardMaterial | null => {
    if (!baseEmissive) {
      return null;
    }
    const mat = baseEmissive.clone();
    mat.name = name;
    mat.color.set(color);
    mat.emissive.set('#FFF0D6');
    mat.emissiveIntensity = emissiveIntensity;
    mat.roughness = 0.2;
    mat.metalness = 0.05;
    mat.toneMapped = false;
    mat.needsUpdate = true;
    return mat;
  };

  const assets: GalleryKitAssets = {
    pillarParts: collectSharedMeshParts(nodes.GalleryBayPillar, true),
    frameEdgeBarParts: collectSharedMeshParts(nodes.FrameEdgeBar, true),
    frameCornerCapParts: collectSharedMeshParts(nodes.FrameCornerCap, true),
    spotlightMountParts: collectSharedMeshParts(nodes.TrackSpotlightMount, false),
    spotlightHeadParts: collectSharedMeshParts(nodes.TrackSpotlightHead, false),
    plaqueMountParts: collectSharedMeshParts(nodes.GalleryPlaqueMount, false),
    nodes,
    brassHoverMaterial,
    spotlightLensLitMaterial: createLensVariant(
      'mat_spotlight_lens_lit',
      '#FFF0D6',
      2.4
    ),
    spotlightLensUnlitMaterial: createLensVariant(
      'mat_spotlight_lens_unlit',
      '#23201D',
      0.0
    ),
  };

  galleryKitCache.set(sourceScene, assets);
  return assets;
}
