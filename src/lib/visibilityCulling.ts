import * as THREE from 'three';
import type { AABB } from '@/lib/spatialCollision';
import type { NavigationMode } from '@/store/useMuseumStore';

export const HIDE_DELAY_MS = 1500;
export const MAX_VISIBILITY_DISTANCE = 48;
export const EXTERIOR_HUB_PROXIMITY_Z = 14.5;

export interface ZoneVisibilityInput {
  camera: THREE.Camera;
  frustum: THREE.Frustum;
  zoneBounds: AABB | THREE.Box3;
  zoneId: string;
  navMode: NavigationMode;
  activeRoomId: string | null;
  targetRoomId: string | null;
}

export interface ZoneHysteresisState {
  visible: boolean;
  inPov: boolean;
  outOfPovSinceMs: number | null;
}

// Pre-allocated scratch math objects so per-frame frustum culling allocates nothing
const _scratchBox = new THREE.Box3();
const _scratchClosest = new THREE.Vector3();

export function updateCameraFrustum(
  camera: THREE.Camera,
  outFrustum: THREE.Frustum,
  scratchMatrix: THREE.Matrix4
): THREE.Frustum {
  scratchMatrix.multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse
  );
  outFrustum.setFromProjectionMatrix(scratchMatrix);
  return outFrustum;
}

export function getCorridorZoneId(roomId: string): string {
  return `corridor-${roomId}`;
}

export function isZoneForcedVisible(
  zoneId: string,
  navMode: NavigationMode,
  activeRoomId: string | null,
  targetRoomId: string | null
): boolean {
  if (targetRoomId !== null) {
    if (
      zoneId === targetRoomId ||
      zoneId === getCorridorZoneId(targetRoomId) ||
      zoneId === 'hub'
    ) {
      return true;
    }
  }

  if (navMode === 'transitioning') {
    if (zoneId === 'hub') {
      return true;
    }
    if (
      activeRoomId !== null &&
      (zoneId === activeRoomId || zoneId === getCorridorZoneId(activeRoomId))
    ) {
      return true;
    }
    if (
      targetRoomId !== null &&
      (zoneId === targetRoomId || zoneId === getCorridorZoneId(targetRoomId))
    ) {
      return true;
    }
  }

  if (
    activeRoomId !== null &&
    (zoneId === activeRoomId || zoneId === getCorridorZoneId(activeRoomId))
  ) {
    return true;
  }

  return false;
}

export function evaluateZoneVisibility({
  camera,
  frustum,
  zoneBounds,
  zoneId,
  navMode,
  activeRoomId,
  targetRoomId,
}: ZoneVisibilityInput): boolean {
  if (isZoneForcedVisible(zoneId, navMode, activeRoomId, targetRoomId)) {
    return true;
  }

  if (zoneId === 'exterior' && navMode === 'exterior') {
    return true;
  }

  if (
    zoneId === 'hub' &&
    (navMode === 'hub' ||
      (navMode === 'exterior' && camera.position.z <= EXTERIOR_HUB_PROXIMITY_Z))
  ) {
    return true;
  }

  if (zoneId === 'hub' && navMode === 'room') {
    return false;
  }

  // Non-active/non-target gallery wings and corridors are enclosed behind Hub and wing walls
  if (zoneId !== 'exterior' && zoneId !== 'hub') {
    return false;
  }

  // Exterior is occluded once inside a gallery wing
  if (zoneId === 'exterior' && navMode === 'room') {
    return false;
  }

  const box =
    zoneBounds instanceof THREE.Box3
      ? zoneBounds
      : _scratchBox.set(
          _scratchBox.min.set(
            zoneBounds.minX,
            zoneBounds.minY,
            zoneBounds.minZ
          ),
          _scratchBox.max.set(
            zoneBounds.maxX,
            zoneBounds.maxY,
            zoneBounds.maxZ
          )
        );

  if (!frustum.intersectsBox(box)) {
    return false;
  }

  box.clampPoint(camera.position, _scratchClosest);
  return (
    camera.position.distanceToSquared(_scratchClosest) <=
    MAX_VISIBILITY_DISTANCE * MAX_VISIBILITY_DISTANCE
  );
}

export function createZoneHysteresisState(
  initialVisible: boolean
): ZoneHysteresisState {
  return {
    visible: initialVisible,
    inPov: initialVisible,
    outOfPovSinceMs: null,
  };
}

export function stepZoneHysteresis(
  state: ZoneHysteresisState,
  inPov: boolean,
  nowMs: number,
  hideDelayMs: number = HIDE_DELAY_MS
): boolean {
  if (inPov) {
    state.inPov = true;
    state.outOfPovSinceMs = null;
    if (!state.visible) {
      state.visible = true;
      return true;
    }
    return false;
  }

  state.inPov = false;
  if (!state.visible) {
    state.outOfPovSinceMs = null;
    return false;
  }

  if (state.outOfPovSinceMs === null) {
    state.outOfPovSinceMs = nowMs;
    return false;
  }

  if (nowMs - state.outOfPovSinceMs >= hideDelayMs) {
    state.visible = false;
    state.outOfPovSinceMs = null;
    return true;
  }

  return false;
}
