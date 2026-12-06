import * as THREE from 'three';
import {
  CameraWaypoint,
  getExhibitById,
  getRoomById,
  ROOMS_CONFIG,
} from '@/data/rooms.config';

interface WaypointSample {
  progress: number;
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
}

const flattenedWaypoints: WaypointSample[] = (() => {
  const raw: CameraWaypoint[] = ROOMS_CONFIG.flatMap(
    (room) => room.cameraWaypoints
  );
  const deduped: WaypointSample[] = [];

  for (const wp of raw) {
    const prev = deduped[deduped.length - 1];
    if (prev && Math.abs(prev.progress - wp.progress) < 0.0001) {
      continue;
    }
    deduped.push({
      progress: wp.progress,
      position: new THREE.Vector3(...wp.position),
      lookAt: new THREE.Vector3(...wp.lookAt),
    });
  }

  return deduped;
})();

const positionCurve = new THREE.CatmullRomCurve3(
  flattenedWaypoints.map((w) => w.position),
  false,
  'catmullrom',
  0.35
);

const lookAtCurve = new THREE.CatmullRomCurve3(
  flattenedWaypoints.map((w) => w.lookAt),
  false,
  'catmullrom',
  0.35
);

function mapProgressToCurveT(progress: number): number {
  const clamped = Math.min(1, Math.max(0, progress));
  const count = flattenedWaypoints.length;
  if (count <= 1) return 0;

  for (let i = 0; i < count - 1; i++) {
    const start = flattenedWaypoints[i];
    const end = flattenedWaypoints[i + 1];
    if (clamped >= start.progress && clamped <= end.progress) {
      const span = Math.max(0.0001, end.progress - start.progress);
      const localT = (clamped - start.progress) / span;
      return (i + localT) / (count - 1);
    }
  }

  return clamped;
}

export function sampleCameraPose(
  progress: number,
  outPosition: THREE.Vector3,
  outLookAt: THREE.Vector3
): void {
  const t = mapProgressToCurveT(progress);
  positionCurve.getPoint(t, outPosition);
  lookAtCurve.getPoint(t, outLookAt);
}

export function getExhibitFocusPose(
  exhibitId: string,
  outPosition: THREE.Vector3,
  outLookAt: THREE.Vector3
): boolean {
  const exhibit = getExhibitById(exhibitId);
  if (!exhibit) return false;
  outPosition.set(...exhibit.focusPosition);
  outLookAt.set(...exhibit.focusLookAt);
  return true;
}

export function getRoomFocusProgress(roomId: string): number {
  const room = getRoomById(roomId);
  if (!room) return 0;
  return room.scrollStart;
}
