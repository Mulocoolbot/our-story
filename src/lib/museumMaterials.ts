import * as THREE from 'three';

export const MUSEUM_PALETTE = {
  backgroundFog: '#0E0D0C',
  travertineDark: '#1C1B19',
  foyerPlaster: '#242220',
  galleryPlaster: '#1B1A18',
  recessPlaster: '#141311',
  architecturalTrim: '#151412',
  plaqueBacking: '#161513',
  galleryStone: '#F4F2EE',
  mutedBrass: '#A68A64',
  mutedBrassHover: '#C2A478',
  warmCove: '#E8C99B',
  skylightDiffuser: '#F5E7CE',
  skylightEmissive: '#EED4A8',
  matBoard: '#EAE6DF',
} as const;

export const MUSEUM_CC0_TEXTURE_PATHS = {
  floor: {
    map: '/textures/floor-stone/marble_01_diff_1k.jpg',
    normalMap: '/textures/floor-stone/marble_01_nor_gl_1k.jpg',
    roughnessMap: '/textures/floor-stone/marble_01_rough_1k.jpg',
  },
  wall: {
    map: '/textures/wall-plaster/painted_plaster_wall_diff_1k.jpg',
    normalMap: '/textures/wall-plaster/painted_plaster_wall_nor_gl_1k.jpg',
    roughnessMap: '/textures/wall-plaster/painted_plaster_wall_rough_1k.jpg',
  },
} as const;

export type MaterialSourceMode =
  | 'cc0-textures'
  | 'procedural-pbr'
  | 'baked-glb';

export interface MaterialTextureOverrides {
  floorMap?: THREE.Texture;
  floorNormalMap?: THREE.Texture;
  floorRoughnessMap?: THREE.Texture;
  wallMap?: THREE.Texture;
  wallNormalMap?: THREE.Texture;
  wallRoughnessMap?: THREE.Texture;
}

export interface MuseumMaterialOptions {
  mode?: MaterialSourceMode;
  floorRepeat?: [number, number];
  wallRepeat?: [number, number];
  anisotropy?: number;
  textures?: MaterialTextureOverrides;
}

export interface MuseumMaterialSet {
  mode: MaterialSourceMode;
  floorTravertine: THREE.MeshStandardMaterial;
  foyerWallPlaster: THREE.MeshStandardMaterial;
  galleryWallPlaster: THREE.MeshStandardMaterial;
  recessWallPlaster: THREE.MeshStandardMaterial;
  architecturalTrim: THREE.MeshStandardMaterial;
  mutedBrass: THREE.MeshStandardMaterial;
  mutedBrassHover: THREE.MeshStandardMaterial;
  coveEmissive: THREE.MeshStandardMaterial;
  skylightDiffuser: THREE.MeshStandardMaterial;
  plaqueBacking: THREE.MeshStandardMaterial;
  matBoard: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function configureTexture(
  texture: THREE.Texture,
  repeat: [number, number],
  anisotropy: number,
  isColor: boolean
): THREE.Texture {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.anisotropy = anisotropy;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

interface ProceduralPbrMaps {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

function generateProceduralMaps(
  kind: 'travertine' | 'plaster',
  size: number,
  repeat: [number, number],
  anisotropy: number
): ProceduralPbrMaps | null {
  if (typeof document === 'undefined') return null;

  const rand = mulberry32(kind === 'travertine' ? 4109 : 8821);

  const diffCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  const normCanvas = document.createElement('canvas');
  diffCanvas.width = roughCanvas.width = normCanvas.width = size;
  diffCanvas.height = roughCanvas.height = normCanvas.height = size;

  const diffCtx = diffCanvas.getContext('2d');
  const roughCtx = roughCanvas.getContext('2d');
  const normCtx = normCanvas.getContext('2d');
  if (!diffCtx || !roughCtx || !normCtx) return null;

  const diffImg = diffCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);
  const normImg = normCtx.createImageData(size, size);
  const heightField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const vein =
      kind === 'travertine'
        ? Math.sin((y / size) * Math.PI * 6) * 0.5 +
          Math.sin((y / size) * Math.PI * 14) * 0.25
        : 0;

    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const noise = (rand() - 0.5) * (kind === 'travertine' ? 0.14 : 0.18);
      const streak =
        kind === 'travertine'
          ? Math.sin(((x + y * 0.35) / size) * Math.PI * 10) * 0.08 + vein * 0.08
          : Math.sin((x / size) * Math.PI * 8) *
            Math.cos((y / size) * Math.PI * 8) *
            0.04;

      const h = Math.min(1, Math.max(0, 0.5 + noise + streak));
      heightField[idx] = h;

      const p = idx * 4;
      const diffVal = Math.round(218 + (h - 0.5) * 44);
      diffImg.data[p] = diffVal;
      diffImg.data[p + 1] = diffVal - 2;
      diffImg.data[p + 2] = diffVal - 6;
      diffImg.data[p + 3] = 255;

      const roughBase = kind === 'travertine' ? 185 : 230;
      const roughVal = Math.min(
        250,
        Math.max(145, Math.round(roughBase + (0.5 - h) * 36))
      );
      roughImg.data[p] = roughVal;
      roughImg.data[p + 1] = roughVal;
      roughImg.data[p + 2] = roughVal;
      roughImg.data[p + 3] = 255;
    }
  }

  const normalStrength = kind === 'travertine' ? 1.4 : 1.1;
  for (let y = 0; y < size; y++) {
    const yPrev = (y - 1 + size) % size;
    const yNext = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xPrev = (x - 1 + size) % size;
      const xNext = (x + 1) % size;

      const dx =
        (heightField[y * size + xNext] - heightField[y * size + xPrev]) *
        normalStrength;
      const dy =
        (heightField[yNext * size + x] - heightField[yPrev * size + x]) *
        normalStrength;

      const nx = -dx;
      const ny = -dy;
      const nz = 1;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const p = (y * size + x) * 4;
      normImg.data[p] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      normImg.data[p + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      normImg.data[p + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      normImg.data[p + 3] = 255;
    }
  }

  diffCtx.putImageData(diffImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  normCtx.putImageData(normImg, 0, 0);

  const map = new THREE.CanvasTexture(diffCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  const normalMap = new THREE.CanvasTexture(normCanvas);

  configureTexture(map, repeat, anisotropy, true);
  configureTexture(roughnessMap, repeat, anisotropy, false);
  configureTexture(normalMap, repeat, anisotropy, false);

  return { map, roughnessMap, normalMap };
}

export function createMuseumMaterialSet(
  options: MuseumMaterialOptions = {}
): MuseumMaterialSet {
  const mode: MaterialSourceMode = options.mode ?? 'cc0-textures';
  const floorRepeat: [number, number] = options.floorRepeat ?? [3, 3];
  const wallRepeat: [number, number] = options.wallRepeat ?? [2, 1];
  const anisotropy = options.anisotropy ?? 4;
  const overrides = options.textures;
  const ownedTextures: THREE.Texture[] = [];

  const cloneAndTrack = (
    source: THREE.Texture | undefined,
    repeat: [number, number],
    isColor: boolean
  ): THREE.Texture | undefined => {
    if (!source) return undefined;
    const cloned = source.clone();
    configureTexture(cloned, repeat, anisotropy, isColor);
    ownedTextures.push(cloned);
    return cloned;
  };

  let floorMap =
    mode === 'cc0-textures'
      ? cloneAndTrack(overrides?.floorMap, floorRepeat, true)
      : undefined;
  let floorNormalMap =
    mode === 'cc0-textures'
      ? cloneAndTrack(overrides?.floorNormalMap, floorRepeat, false)
      : undefined;
  let floorRoughnessMap =
    mode === 'cc0-textures'
      ? cloneAndTrack(overrides?.floorRoughnessMap, floorRepeat, false)
      : undefined;

  if (!floorMap || !floorNormalMap || !floorRoughnessMap) {
    const procFloor = generateProceduralMaps(
      'travertine',
      512,
      floorRepeat,
      anisotropy
    );
    if (procFloor) {
      floorMap = procFloor.map;
      floorNormalMap = procFloor.normalMap;
      floorRoughnessMap = procFloor.roughnessMap;
      ownedTextures.push(
        procFloor.map,
        procFloor.normalMap,
        procFloor.roughnessMap
      );
    }
  }

  let wallMap =
    mode === 'cc0-textures'
      ? cloneAndTrack(overrides?.wallMap, wallRepeat, true)
      : undefined;
  let wallNormalMap =
    mode === 'cc0-textures'
      ? cloneAndTrack(overrides?.wallNormalMap, wallRepeat, false)
      : undefined;
  let wallRoughnessMap =
    mode === 'cc0-textures'
      ? cloneAndTrack(overrides?.wallRoughnessMap, wallRepeat, false)
      : undefined;

  if (!wallMap || !wallNormalMap || !wallRoughnessMap) {
    const procWall = generateProceduralMaps(
      'plaster',
      512,
      wallRepeat,
      anisotropy
    );
    if (procWall) {
      wallMap = procWall.map;
      wallNormalMap = procWall.normalMap;
      wallRoughnessMap = procWall.roughnessMap;
      ownedTextures.push(
        procWall.map,
        procWall.normalMap,
        procWall.roughnessMap
      );
    }
  }

  const floorTravertine = new THREE.MeshStandardMaterial({
    map: floorMap,
    normalMap: floorNormalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: floorRoughnessMap,
    color: MUSEUM_PALETTE.travertineDark,
    roughness: 0.62,
    metalness: 0.06,
  });

  const foyerWallPlaster = new THREE.MeshStandardMaterial({
    map: wallMap,
    normalMap: wallNormalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: wallRoughnessMap,
    color: MUSEUM_PALETTE.foyerPlaster,
    roughness: 0.88,
    metalness: 0.02,
  });

  const galleryWallPlaster = new THREE.MeshStandardMaterial({
    map: wallMap,
    normalMap: wallNormalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: wallRoughnessMap,
    color: MUSEUM_PALETTE.galleryPlaster,
    roughness: 0.91,
    metalness: 0.02,
  });

  const recessWallPlaster = new THREE.MeshStandardMaterial({
    map: wallMap,
    normalMap: wallNormalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughnessMap: wallRoughnessMap,
    color: MUSEUM_PALETTE.recessPlaster,
    roughness: 0.93,
    metalness: 0.02,
  });

  const architecturalTrim = new THREE.MeshStandardMaterial({
    color: MUSEUM_PALETTE.architecturalTrim,
    roughness: 0.72,
    metalness: 0.08,
  });

  const mutedBrass = new THREE.MeshStandardMaterial({
    color: MUSEUM_PALETTE.mutedBrass,
    roughness: 0.34,
    metalness: 0.78,
  });

  const mutedBrassHover = new THREE.MeshStandardMaterial({
    color: MUSEUM_PALETTE.mutedBrassHover,
    roughness: 0.26,
    metalness: 0.82,
  });

  const coveEmissive = new THREE.MeshStandardMaterial({
    color: MUSEUM_PALETTE.warmCove,
    emissive: MUSEUM_PALETTE.warmCove,
    emissiveIntensity: 1.55,
    roughness: 0.3,
    toneMapped: false,
  });

  const skylightDiffuser = new THREE.MeshStandardMaterial({
    color: MUSEUM_PALETTE.skylightDiffuser,
    emissive: MUSEUM_PALETTE.skylightEmissive,
    emissiveIntensity: 1.45,
    roughness: 0.25,
    toneMapped: false,
  });

  const plaqueBacking = new THREE.MeshStandardMaterial({
    color: MUSEUM_PALETTE.plaqueBacking,
    roughness: 0.82,
    metalness: 0.08,
  });

  const matBoard = new THREE.MeshStandardMaterial({
    color: MUSEUM_PALETTE.matBoard,
    roughness: 0.92,
    metalness: 0.0,
  });

  const materials: THREE.Material[] = [
    floorTravertine,
    foyerWallPlaster,
    galleryWallPlaster,
    recessWallPlaster,
    architecturalTrim,
    mutedBrass,
    mutedBrassHover,
    coveEmissive,
    skylightDiffuser,
    plaqueBacking,
    matBoard,
  ];

  const dispose = () => {
    for (const mat of materials) {
      mat.dispose();
    }
    for (const tex of ownedTextures) {
      tex.dispose();
    }
  };

  return {
    mode,
    floorTravertine,
    foyerWallPlaster,
    galleryWallPlaster,
    recessWallPlaster,
    architecturalTrim,
    mutedBrass,
    mutedBrassHover,
    coveEmissive,
    skylightDiffuser,
    plaqueBacking,
    matBoard,
    dispose,
  };
}
