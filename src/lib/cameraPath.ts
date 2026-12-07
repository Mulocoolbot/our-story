import * as THREE from 'three';
import {
  BAY_SPACING,
  CAMERA_EYE_Y,
  ENTRY_ZONE_LENGTH,
  EXHIBIT_CENTER_Y,
  MUSEUM_LAYOUT,
  MuseumLayout,
  getComputedExhibitById,
  getComputedRoomById,
} from '@/lib/roomLayout';

export interface MuseumCameraPath {
  positionCurve: THREE.CatmullRomCurve3;
  lookAtCurve: THREE.CatmullRomCurve3;
  roomStartProgress: Map<string, number>;
  exhibitCenterProgress: Map<string, number>;
  controlPointCount: number;
}

export interface ActiveCameraContext {
  activeRoomId: string;
  nearestExhibitId: string | null;
  nearestExhibitIndex: number | null;
}

const DWELL_HALF_Z = 0.9;
const LOOK_OFFSET_Z = 0.14;
const APPROACH_OFFSET_X = 0.45;
const CENTER_OFFSET_X = 0.65;
const MIN_CHORD_LENGTH = 0.01;

const pathCache = new WeakMap<MuseumLayout, MuseumCameraPath>();
const scratchContextPos = new THREE.Vector3();

function enforceMinimumSeparation(points: THREE.Vector3[]): void {
  for (let i = 1; i < points.length; i++) {
    if (points[i].distanceTo(points[i - 1]) < MIN_CHORD_LENGTH) {
      points[i].z -= 0.02;
    }
  }
}

export function buildMuseumCameraPath(
  layout: MuseumLayout
): MuseumCameraPath {
  const positionPoints: THREE.Vector3[] = [];
  const lookAtPoints: THREE.Vector3[] = [];
  const roomStartIndex = new Map<string, number>();
  const exhibitCenterIndex = new Map<string, number>();

  if (layout.rooms.length === 0) {
    positionPoints.push(
      new THREE.Vector3(0, CAMERA_EYE_Y, 0),
      new THREE.Vector3(0, CAMERA_EYE_Y, -2)
    );
    lookAtPoints.push(
      new THREE.Vector3(0, CAMERA_EYE_Y, -4),
      new THREE.Vector3(0, CAMERA_EYE_Y, -6)
    );

    return {
      positionCurve: new THREE.CatmullRomCurve3(
        positionPoints,
        false,
        'centripetal'
      ),
      lookAtCurve: new THREE.CatmullRomCurve3(
        lookAtPoints,
        false,
        'centripetal'
      ),
      roomStartProgress: new Map<string, number>(),
      exhibitCenterProgress: new Map<string, number>(),
      controlPointCount: positionPoints.length,
    };
  }

  for (let r = 0; r < layout.rooms.length; r++) {
    const room = layout.rooms[r];
    roomStartIndex.set(room.id, positionPoints.length);

    if (r === 0 && room.type === 'foyer') {
      positionPoints.push(new THREE.Vector3(0, CAMERA_EYE_Y, room.zStart - 1.4));
      lookAtPoints.push(new THREE.Vector3(0, 2.55, room.zEnd + 0.23));

      if (room.exhibits.length === 0) {
        positionPoints.push(
          new THREE.Vector3(0, CAMERA_EYE_Y, room.zStart - room.length * 0.62)
        );
        lookAtPoints.push(new THREE.Vector3(0, 2.0, room.zEnd - 3.0));
      }
    } else {
      const entryZ = room.zStart - Math.min(2.0, ENTRY_ZONE_LENGTH * 0.48);
      positionPoints.push(new THREE.Vector3(0, CAMERA_EYE_Y, entryZ));
      lookAtPoints.push(
        new THREE.Vector3(
          0,
          1.85,
          room.zStart - Math.min(room.length * 0.6, 9.5)
        )
      );
    }

    for (const exhibit of room.exhibits) {
      const inwardSign = exhibit.side === 'left' ? 1 : -1;
      const frameX = exhibit.position[0];
      const exhibitZ = exhibit.position[2];
      const approachX = inwardSign * APPROACH_OFFSET_X;
      const centerX = inwardSign * CENTER_OFFSET_X;

      positionPoints.push(
        new THREE.Vector3(approachX, CAMERA_EYE_Y, exhibitZ + DWELL_HALF_Z)
      );
      lookAtPoints.push(
        new THREE.Vector3(frameX, EXHIBIT_CENTER_Y, exhibitZ + LOOK_OFFSET_Z)
      );

      exhibitCenterIndex.set(exhibit.id, positionPoints.length);
      positionPoints.push(
        new THREE.Vector3(centerX, CAMERA_EYE_Y, exhibitZ)
      );
      lookAtPoints.push(
        new THREE.Vector3(frameX, EXHIBIT_CENTER_Y, exhibitZ)
      );

      positionPoints.push(
        new THREE.Vector3(approachX, CAMERA_EYE_Y, exhibitZ - DWELL_HALF_Z)
      );
      lookAtPoints.push(
        new THREE.Vector3(frameX, EXHIBIT_CENTER_Y, exhibitZ - LOOK_OFFSET_Z)
      );
    }

    if (r < layout.corridors.length) {
      const corridor = layout.corridors[r];
      const nextRoom = layout.rooms[r + 1];

      if (room.exhibits.length > 0) {
        positionPoints.push(
          new THREE.Vector3(0, CAMERA_EYE_Y, room.zEnd + 1.8)
        );
        lookAtPoints.push(new THREE.Vector3(0, 1.8, corridor.zEnd - 3.0));
      }

      positionPoints.push(
        new THREE.Vector3(0, CAMERA_EYE_Y, corridor.zCenter)
      );
      lookAtPoints.push(new THREE.Vector3(0, 1.82, nextRoom.zStart - 6.0));
    }
  }

  if (layout.wishlistPortal) {
    const portal = layout.wishlistPortal;
    const approachZ = portal.cameraPos[2] + 1.5;
    const lastZ = positionPoints[positionPoints.length - 1]?.z ?? 0;

    if (lastZ - approachZ >= 0.5) {
      positionPoints.push(new THREE.Vector3(0, CAMERA_EYE_Y, approachZ));
      lookAtPoints.push(new THREE.Vector3(0, 1.85, portal.wallZ + 0.25));
    }

    positionPoints.push(new THREE.Vector3(...portal.cameraPos));
    lookAtPoints.push(new THREE.Vector3(...portal.lookAt));
  }

  enforceMinimumSeparation(positionPoints);
  enforceMinimumSeparation(lookAtPoints);

  const count = positionPoints.length;
  const denom = Math.max(1, count - 1);

  const roomStartProgress = new Map<string, number>();
  for (const [roomId, idx] of roomStartIndex.entries()) {
    roomStartProgress.set(roomId, idx / denom);
  }

  const exhibitCenterProgress = new Map<string, number>();
  for (const [exhibitId, idx] of exhibitCenterIndex.entries()) {
    exhibitCenterProgress.set(exhibitId, idx / denom);
  }

  return {
    positionCurve: new THREE.CatmullRomCurve3(
      positionPoints,
      false,
      'centripetal'
    ),
    lookAtCurve: new THREE.CatmullRomCurve3(lookAtPoints, false, 'centripetal'),
    roomStartProgress,
    exhibitCenterProgress,
    controlPointCount: count,
  };
}

function getCachedMuseumCameraPath(layout: MuseumLayout): MuseumCameraPath {
  const existing = pathCache.get(layout);
  if (existing) return existing;

  const built = buildMuseumCameraPath(layout);
  pathCache.set(layout, built);
  return built;
}

const defaultCameraPath = getCachedMuseumCameraPath(MUSEUM_LAYOUT);

export function getActiveContextAtProgress(
  layout: MuseumLayout,
  progress: number
): ActiveCameraContext {
  if (layout.rooms.length === 0) {
    return {
      activeRoomId: '',
      nearestExhibitId: null,
      nearestExhibitIndex: null,
    };
  }

  const clamped = Math.min(1, Math.max(0, progress));
  const path = getCachedMuseumCameraPath(layout);
  path.positionCurve.getPoint(clamped, scratchContextPos);
  const camZ = scratchContextPos.z;

  let activeRoom = layout.rooms[0];
  for (let i = 0; i < layout.corridors.length; i++) {
    if (camZ <= layout.corridors[i].zCenter) {
      activeRoom = layout.rooms[i + 1];
    } else {
      break;
    }
  }

  let bestExhibit = activeRoom.exhibits[0];
  let bestDist = Infinity;

  for (const exhibit of activeRoom.exhibits) {
    const dist = Math.abs(camZ - exhibit.position[2]);
    if (dist < bestDist) {
      bestDist = dist;
      bestExhibit = exhibit;
    }
  }

  if (bestExhibit && bestDist <= BAY_SPACING * 0.55) {
    return {
      activeRoomId: activeRoom.id,
      nearestExhibitId: bestExhibit.id,
      nearestExhibitIndex: bestExhibit.index,
    };
  }

  return {
    activeRoomId: activeRoom.id,
    nearestExhibitId: null,
    nearestExhibitIndex: null,
  };
}

export function sampleCameraPose(
  progress: number,
  outPosition: THREE.Vector3,
  outLookAt: THREE.Vector3
): void {
  const clamped = Math.min(1, Math.max(0, progress));
  defaultCameraPath.positionCurve.getPoint(clamped, outPosition);
  defaultCameraPath.lookAtCurve.getPoint(clamped, outLookAt);
}

export function getExhibitFocusPose(
  exhibitId: string,
  outPosition: THREE.Vector3,
  outLookAt: THREE.Vector3
): boolean {
  const exhibit = getComputedExhibitById(exhibitId);
  if (!exhibit) return false;
  outPosition.set(...exhibit.inspectCameraPos);
  outLookAt.set(...exhibit.inspectLookAt);
  return true;
}

export function getRoomFocusProgress(roomId: string): number {
  const progress = defaultCameraPath.roomStartProgress.get(roomId);
  if (progress !== undefined) return progress;
  const room = getComputedRoomById(roomId);
  return room ? room.scrollStart : 0;
}
