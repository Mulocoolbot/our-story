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
export const MUSEUM_MODEL_PATHS = [MUSEUM_EXTERIOR_GLB, LOBBY_HUB_GLB] as const;

const GLB_MATERIAL_PRESETS: Record<string, PbrMaterialPreset> = {
  mat_dark_travertine: 'stone',
  mat_warm_plaster: 'plaster',
  mat_muted_brass: 'brass',
  mat_stone_bench: 'bench',
};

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
