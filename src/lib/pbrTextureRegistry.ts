import * as THREE from 'three';

export const PBR_TEXTURE_PATHS = {
  stone: {
    map: '/textures/pbr/stone_albedo.webp',
    normalMap: '/textures/pbr/stone_normal.webp',
    roughnessMap: '/textures/pbr/stone_roughness.webp',
  },
  plaster: {
    map: '/textures/pbr/plaster_albedo.webp',
    normalMap: '/textures/pbr/plaster_normal.webp',
    roughnessMap: '/textures/pbr/plaster_roughness.webp',
  },
  brass: {
    normalMap: '/textures/pbr/brass_normal.webp',
    roughnessMap: '/textures/pbr/brass_roughness.webp',
  },
  leather: {
    normalMap: '/textures/pbr/leather_normal.webp',
    roughnessMap: '/textures/pbr/leather_roughness.webp',
  },
} as const;

export type PbrMaterialPreset =
  | 'stone'
  | 'plaster'
  | 'brass'
  | 'bench'
  | 'leather';

export interface ApplyPbrMaterialOptions {
  repeat?: [number, number];
  color?: string;
  roughness?: number;
  metalness?: number;
  normalScale?: [number, number];
  envMapIntensity?: number;
  aoMapIntensity?: number;
  preserveMap?: boolean;
  anisotropy?: number;
  trackOwnedTexture?: (texture: THREE.Texture) => void;
}

interface PresetDefaults {
  color?: string;
  roughness: number;
  metalness: number;
  normalScale: [number, number];
  envMapIntensity: number;
}

const PRESET_DEFAULTS: Record<PbrMaterialPreset, PresetDefaults> = {
  stone: {
    color: '#3A3733',
    roughness: 0.72,
    metalness: 0.06,
    normalScale: [0.65, 0.65],
    envMapIntensity: 0.85,
  },
  plaster: {
    color: '#3D3A36',
    roughness: 0.9,
    metalness: 0.02,
    normalScale: [0.58, 0.58],
    envMapIntensity: 0.65,
  },
  bench: {
    color: '#48433D',
    roughness: 0.64,
    metalness: 0.05,
    normalScale: [0.6, 0.6],
    envMapIntensity: 0.9,
  },
  brass: {
    roughness: 0.32,
    metalness: 0.85,
    normalScale: [0.42, 0.42],
    envMapIntensity: 1.45,
  },
  leather: {
    roughness: 0.7,
    metalness: 0.06,
    normalScale: [0.55, 0.55],
    envMapIntensity: 0.9,
  },
};

const DEFAULT_ANISOTROPY = 8;

let sharedLoader: THREE.TextureLoader | null = null;
let cachedIsSoftwareRenderer: boolean | null = null;
let cachedMaxAnisotropy: number | null = null;
const textureCache = new Map<string, THREE.Texture>();

export function isSoftwareWebGLRenderer(): boolean {
  if (cachedIsSoftwareRenderer !== null) {
    return cachedIsSoftwareRenderer;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) {
      cachedIsSoftwareRenderer = false;
      return false;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const unmaskedRenderer = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '')
      : '';
    const basicRenderer = String(gl.getParameter(gl.RENDERER) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const softwarePattern = /swiftshader|llvmpipe|software|mesa offscreen/i;
    cachedIsSoftwareRenderer =
      softwarePattern.test(unmaskedRenderer) ||
      softwarePattern.test(basicRenderer);
  } catch {
    cachedIsSoftwareRenderer = false;
  }
  return cachedIsSoftwareRenderer;
}

export function getMaxSupportedAnisotropy(): number {
  if (cachedMaxAnisotropy !== null) {
    return cachedMaxAnisotropy;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return DEFAULT_ANISOTROPY;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) {
      cachedMaxAnisotropy = DEFAULT_ANISOTROPY;
      return cachedMaxAnisotropy;
    }
    const ext =
      gl.getExtension('EXT_texture_filter_anisotropic') ??
      gl.getExtension('MOZ_EXT_texture_filter_anisotropic') ??
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    const maxVal = ext
      ? Number(gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) ?? 1)
      : 1;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedMaxAnisotropy = Math.max(1, Number.isFinite(maxVal) ? maxVal : 1);
  } catch {
    cachedMaxAnisotropy = DEFAULT_ANISOTROPY;
  }
  return cachedMaxAnisotropy;
}

export function registerRendererAnisotropy(gl: THREE.WebGLRenderer): void {
  const maxVal = gl.capabilities.getMaxAnisotropy();
  cachedMaxAnisotropy = Math.max(
    1,
    Number.isFinite(maxVal) ? maxVal : DEFAULT_ANISOTROPY
  );
  const effectiveAniso = resolveEffectiveAnisotropy(DEFAULT_ANISOTROPY);
  const effectiveMinFilter = resolveMinFilter();
  for (const texture of textureCache.values()) {
    texture.anisotropy = effectiveAniso;
    texture.minFilter = effectiveMinFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
  }
}

export function resolveEffectiveAnisotropy(
  requested: number,
  _isRoughness = false
): number {
  if (isSoftwareWebGLRenderer()) {
    return 1;
  }
  const maxSupported = getMaxSupportedAnisotropy();
  const safeRequested = _isRoughness ? Math.min(8, requested) : requested;
  return Math.max(1, Math.min(8, safeRequested, maxSupported));
}

export function resolveMinFilter(
  _isRoughness = false
): THREE.MinificationTextureFilter {
  if (isSoftwareWebGLRenderer()) {
    return THREE.LinearMipmapNearestFilter;
  }
  return _isRoughness
    ? THREE.LinearMipmapLinearFilter
    : THREE.LinearMipmapLinearFilter;
}

function getTextureLoader(): THREE.TextureLoader | null {
  if (typeof window === 'undefined') {
    return null;
  }
  if (!sharedLoader) {
    sharedLoader = new THREE.TextureLoader();
  }
  return sharedLoader;
}

function configureTextureDefaults(
  texture: THREE.Texture,
  colorSpace: THREE.ColorSpace,
  anisotropy: number,
  isRoughness = false
): THREE.Texture {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = resolveEffectiveAnisotropy(anisotropy, isRoughness);
  texture.generateMipmaps = true;
  texture.minFilter = resolveMinFilter(isRoughness);
  texture.magFilter = THREE.LinearFilter;
  texture.colorSpace = colorSpace;
  texture.channel = 0;
  texture.needsUpdate = true;
  return texture;
}

export function getPbrTexture(
  url: string,
  colorSpace: THREE.ColorSpace,
  repeat?: [number, number],
  trackOwnedTexture?: (texture: THREE.Texture) => void,
  anisotropy: number = DEFAULT_ANISOTROPY,
  isRoughness = false
): THREE.Texture | null {
  const loader = getTextureLoader();
  if (!loader) {
    return null;
  }

  let base = textureCache.get(url);
  if (!base) {
    base = loader.load(url);
    configureTextureDefaults(base, colorSpace, anisotropy, isRoughness);
    textureCache.set(url, base);
  }

  if (!repeat || (repeat[0] === 1 && repeat[1] === 1)) {
    return base;
  }

  const cloned = base.clone();
  configureTextureDefaults(cloned, colorSpace, anisotropy, isRoughness);
  cloned.repeat.set(repeat[0], repeat[1]);
  cloned.needsUpdate = true;
  trackOwnedTexture?.(cloned);
  return cloned;
}

export function getPbrNormalRoughnessPair(
  setName: 'brass' | 'leather',
  repeat?: [number, number],
  trackOwnedTexture?: (texture: THREE.Texture) => void,
  anisotropy: number = DEFAULT_ANISOTROPY
): {
  normalMap: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
} {
  const paths = PBR_TEXTURE_PATHS[setName];
  return {
    normalMap: getPbrTexture(
      paths.normalMap,
      THREE.NoColorSpace,
      repeat,
      trackOwnedTexture,
      anisotropy,
      false
    ),
    roughnessMap: getPbrTexture(
      paths.roughnessMap,
      THREE.NoColorSpace,
      repeat,
      trackOwnedTexture,
      anisotropy,
      true
    ),
  };
}

export function applyPhotorealisticPbrToMaterial(
  mat: THREE.MeshStandardMaterial,
  preset: PbrMaterialPreset,
  options: ApplyPbrMaterialOptions = {}
): void {
  const defaults = PRESET_DEFAULTS[preset];
  const anisotropy = options.anisotropy ?? DEFAULT_ANISOTROPY;
  const repeat = options.repeat;
  const track = options.trackOwnedTexture;

  if (preset === 'stone' || preset === 'bench') {
    const paths = PBR_TEXTURE_PATHS.stone;
    if (!options.preserveMap) {
      const map = getPbrTexture(
        paths.map,
        THREE.SRGBColorSpace,
        repeat,
        track,
        anisotropy
      );
      if (map) mat.map = map;
    }
    const normalMap = getPbrTexture(
      paths.normalMap,
      THREE.NoColorSpace,
      repeat,
      track,
      anisotropy
    );
    const roughnessMap = getPbrTexture(
      paths.roughnessMap,
      THREE.NoColorSpace,
      repeat,
      track,
      anisotropy,
      true
    );
    if (normalMap) mat.normalMap = normalMap;
    if (roughnessMap) mat.roughnessMap = roughnessMap;
  } else if (preset === 'plaster') {
    const paths = PBR_TEXTURE_PATHS.plaster;
    if (!options.preserveMap) {
      const map = getPbrTexture(
        paths.map,
        THREE.SRGBColorSpace,
        repeat,
        track,
        anisotropy
      );
      if (map) mat.map = map;
    }
    const normalMap = getPbrTexture(
      paths.normalMap,
      THREE.NoColorSpace,
      repeat,
      track,
      anisotropy
    );
    const roughnessMap = getPbrTexture(
      paths.roughnessMap,
      THREE.NoColorSpace,
      repeat,
      track,
      anisotropy,
      true
    );
    if (normalMap) mat.normalMap = normalMap;
    if (roughnessMap) mat.roughnessMap = roughnessMap;
  } else if (preset === 'brass' || preset === 'leather') {
    const { normalMap, roughnessMap } = getPbrNormalRoughnessPair(
      preset,
      repeat,
      track,
      anisotropy
    );
    if (normalMap) mat.normalMap = normalMap;
    if (roughnessMap) mat.roughnessMap = roughnessMap;
  }

  const targetColor = options.color ?? defaults.color;
  if (targetColor) {
    mat.color.set(targetColor);
  }

  mat.roughness = options.roughness ?? defaults.roughness;
  mat.metalness = options.metalness ?? defaults.metalness;

  const [nx, ny] = options.normalScale ?? defaults.normalScale;
  if (mat.normalScale) {
    mat.normalScale.set(nx, ny);
  } else {
    mat.normalScale = new THREE.Vector2(nx, ny);
  }

  mat.envMapIntensity = options.envMapIntensity ?? defaults.envMapIntensity;

  // Keep Cycles baked AO active on UV channel 1 (TEXCOORD_1) when present
  if (mat.aoMap) {
    mat.aoMap.channel = 1;
    mat.aoMapIntensity = options.aoMapIntensity ?? 0.85;
  }

  mat.needsUpdate = true;
}

export function disposePbrTextureCache(): void {
  for (const texture of textureCache.values()) {
    texture.dispose();
  }
  textureCache.clear();
}
