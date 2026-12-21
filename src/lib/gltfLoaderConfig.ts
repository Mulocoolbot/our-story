import { useGLTF } from '@react-three/drei';

export const DRACO_DECODER_PATH = '/draco/';
export const MUSEUM_EXTERIOR_GLB = '/models/museum-exterior.glb';
export const LOBBY_HUB_GLB = '/models/lobby-hub.glb';
export const MUSEUM_MODEL_PATHS = [MUSEUM_EXTERIOR_GLB, LOBBY_HUB_GLB] as const;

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
