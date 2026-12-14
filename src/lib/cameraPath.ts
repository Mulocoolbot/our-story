import * as THREE from 'three';
import {
  type ComputedRoom,
  MUSEUM_LAYOUT,
  type MuseumLayout,
  type Vec3,
  getComputedExhibitById,
  getComputedRoomById,
} from '@/lib/roomLayout';

export const EXTERIOR_HUB_START_POS: Vec3 = [0, 1.75, 19.5];
export const EXTERIOR_HUB_END_POS: Vec3 = [0, 1.72, -0.8];
export const EYE_LEVEL_LOOK_Y = 1.65;
export const ROOM_WALK_EYE_Y = 1.68;
export const HUB_TO_ROOM_DURATION_SEC = 2.5;
export const WALK_HEAD_BOB_AMPLITUDE = 0.015;
export const WALK_HEAD_BOB_CYCLES = 4.5;

const MIN_TRANSITION_DURATION_SEC = 2.2;
const MAX_TRANSITION_DURATION_SEC = 2.8;
const TRANSITION_WALK_SPEED = 8.5;
const MIN_SEPARATION = 0.05;

export interface ArcLengthCameraPath {
  positionCurve: THREE.CatmullRomCurve3;
  lookAtCurve: THREE.CatmullRomCurve3;
  arcLength: number;
}

export interface HubToRoomTransitionPath extends ArcLengthCameraPath {
  duration: number;
  roomId: string | null;
}

const exteriorHubPathCache = new WeakMap<MuseumLayout, ArcLengthCameraPath>();
const roomWalkPathCache = new WeakMap<ComputedRoom, ArcLengthCameraPath>();

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function dedupeClosePoints(points: THREE.Vector3[]): THREE.Vector3[] {
  const result: THREE.Vector3[] = [];
  for (const pt of points) {
    if (
      result.length === 0 ||
      pt.distanceTo(result[result.length - 1]) >= MIN_SEPARATION
    ) {
      result.push(pt);
    }
  }
  if (result.length === 1) {
    const p = result[0];
    result.push(new THREE.Vector3(p.x, p.y, p.z - 0.1));
  }
  return result;
}

export function cubicInOut(t: number): number {
  const x = clampUnit(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function computeWalkHeadBob(normalizedTime: number): number {
  const t = clampUnit(normalizedTime);
  const envelope = Math.sin(Math.PI * t);
  return (
    Math.sin(t * Math.PI * 2 * WALK_HEAD_BOB_CYCLES) *
    WALK_HEAD_BOB_AMPLITUDE *
    envelope
  );
}

export function buildExteriorToHubPath(
  layout: MuseumLayout = MUSEUM_LAYOUT
): ArcLengthCameraPath {
  const cached = exteriorHubPathCache.get(layout);
  if (cached) return cached;

  const startPos = layout.exterior.cameraStartPos ?? EXTERIOR_HUB_START_POS;
  const endPos = layout.hub.cameraPos ?? EXTERIOR_HUB_END_POS;

  const positionCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(startPos[0], startPos[1], startPos[2]),
      new THREE.Vector3(0, 1.74, 12.8),
      new THREE.Vector3(0, 1.73, 6.0),
      new THREE.Vector3(endPos[0], endPos[1], endPos[2]),
    ],
    false,
    'centripetal'
  );

  const lookAtCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, EYE_LEVEL_LOOK_Y, 6.0),
      new THREE.Vector3(0, EYE_LEVEL_LOOK_Y, 1.0),
      new THREE.Vector3(0, EYE_LEVEL_LOOK_Y, -3.5),
      new THREE.Vector3(0, EYE_LEVEL_LOOK_Y, -4.5),
    ],
    false,
    'centripetal'
  );

  const built: ArcLengthCameraPath = {
    positionCurve,
    lookAtCurve,
    arcLength: positionCurve.getLength(),
  };

  exteriorHubPathCache.set(layout, built);
  return built;
}

export function buildRoomWalkPath(room: ComputedRoom): ArcLengthCameraPath {
  const cached = roomWalkPathCache.get(room);
  if (cached) return cached;

  const eyeY = room.floorY + ROOM_WALK_EYE_Y;
  const lookY = room.floorY + EYE_LEVEL_LOOK_Y;
  const midZ = (room.cameraStartZ + room.cameraEndZ) / 2;

  const positionCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(room.centerX, eyeY, room.cameraStartZ),
      new THREE.Vector3(room.centerX, eyeY, midZ),
      new THREE.Vector3(room.centerX, eyeY, room.cameraEndZ),
    ],
    false,
    'centripetal'
  );

  const lookAtCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(room.centerX, lookY, room.cameraStartZ - 6.0),
      new THREE.Vector3(room.centerX, lookY, midZ - 6.0),
      new THREE.Vector3(room.centerX, lookY, room.cameraEndZ - 6.0),
    ],
    false,
    'centripetal'
  );

  const built: ArcLengthCameraPath = {
    positionCurve,
    lookAtCurve,
    arcLength: positionCurve.getLength(),
  };

  roomWalkPathCache.set(room, built);
  return built;
}

export function buildHubToRoomPath(
  room: ComputedRoom,
  layout: MuseumLayout = MUSEUM_LAYOUT
): HubToRoomTransitionPath {
  const hubPos = layout.hub.cameraPos ?? EXTERIOR_HUB_END_POS;
  const sideSign = room.centerX < 0 ? -1 : 1;
  const targetEyeY = room.floorY + ROOM_WALK_EYE_Y;
  const targetLookY = room.floorY + EYE_LEVEL_LOOK_Y;

  const positionPoints = dedupeClosePoints([
    new THREE.Vector3(hubPos[0], hubPos[1], hubPos[2]),
    new THREE.Vector3(sideSign * 3.2, 1.71, -4.5),
    new THREE.Vector3(sideSign * 4.4, 1.7 + room.floorY * 0.35, -9.6),
    new THREE.Vector3(room.centerX, targetEyeY, room.zStart + 1.2),
    new THREE.Vector3(room.centerX, targetEyeY, room.cameraStartZ),
  ]);

  const lookAtPoints = dedupeClosePoints([
    new THREE.Vector3(0, EYE_LEVEL_LOOK_Y, -4.5),
    new THREE.Vector3(sideSign * 3.8, EYE_LEVEL_LOOK_Y, -9.5),
    new THREE.Vector3(
      (sideSign * 4.4 + room.centerX) * 0.5,
      (EYE_LEVEL_LOOK_Y + targetLookY) * 0.5,
      room.zStart - 1.5
    ),
    new THREE.Vector3(room.centerX, targetLookY, room.zStart - 4.5),
    new THREE.Vector3(room.centerX, targetLookY, room.cameraStartZ - 6.0),
  ]);

  const positionCurve = new THREE.CatmullRomCurve3(
    positionPoints,
    false,
    'centripetal'
  );
  const lookAtCurve = new THREE.CatmullRomCurve3(
    lookAtPoints,
    false,
    'centripetal'
  );

  const arcLength = positionCurve.getLength();
  const duration = THREE.MathUtils.clamp(
    arcLength / TRANSITION_WALK_SPEED,
    MIN_TRANSITION_DURATION_SEC,
    MAX_TRANSITION_DURATION_SEC
  );

  return {
    positionCurve,
    lookAtCurve,
    arcLength,
    duration,
    roomId: room.id,
  };
}

export function buildRoomToHubPath(
  room: ComputedRoom | undefined,
  fromPosition: THREE.Vector3,
  layout: MuseumLayout = MUSEUM_LAYOUT
): HubToRoomTransitionPath {
  const hubPos = layout.hub.cameraPos ?? EXTERIOR_HUB_END_POS;
  const startX = fromPosition.x;
  const startY = fromPosition.y;
  const startZ = fromPosition.z;
  const sideSign = (room ? room.centerX : startX) < 0 ? -1 : 1;
  const roomExitZ = room ? room.zStart + 1.2 : Math.max(startZ + 3.0, -13.0);
  const roomX = room ? room.centerX : startX;
  const roomLookY = room ? room.floorY + EYE_LEVEL_LOOK_Y : EYE_LEVEL_LOOK_Y;

  const positionPoints = dedupeClosePoints([
    new THREE.Vector3(startX, startY, startZ),
    new THREE.Vector3(roomX, room ? room.floorY + ROOM_WALK_EYE_Y : startY, roomExitZ),
    new THREE.Vector3(sideSign * 4.4, 1.7 + (room?.floorY ?? 0) * 0.35, -9.6),
    new THREE.Vector3(sideSign * 3.2, 1.71, -4.5),
    new THREE.Vector3(hubPos[0], hubPos[1], hubPos[2]),
  ]);

  const lookAtPoints = dedupeClosePoints([
    new THREE.Vector3(roomX, roomLookY, startZ + 4.0),
    new THREE.Vector3(sideSign * 4.4, EYE_LEVEL_LOOK_Y, -9.0),
    new THREE.Vector3(sideSign * 2.4, EYE_LEVEL_LOOK_Y, -4.5),
    new THREE.Vector3(0, EYE_LEVEL_LOOK_Y, -3.5),
    new THREE.Vector3(0, EYE_LEVEL_LOOK_Y, -4.5),
  ]);

  const positionCurve = new THREE.CatmullRomCurve3(
    positionPoints,
    false,
    'centripetal'
  );
  const lookAtCurve = new THREE.CatmullRomCurve3(
    lookAtPoints,
    false,
    'centripetal'
  );

  const arcLength = positionCurve.getLength();
  const duration = THREE.MathUtils.clamp(
    arcLength / TRANSITION_WALK_SPEED,
    MIN_TRANSITION_DURATION_SEC,
    MAX_TRANSITION_DURATION_SEC
  );

  return {
    positionCurve,
    lookAtCurve,
    arcLength,
    duration,
    roomId: null,
  };
}

export function sampleExteriorToHubPose(
  progress: number,
  outPosition: THREE.Vector3,
  outLookAt: THREE.Vector3,
  layout: MuseumLayout = MUSEUM_LAYOUT
): void {
  const path = buildExteriorToHubPath(layout);
  const t = clampUnit(progress);
  path.positionCurve.getPointAt(t, outPosition);
  path.lookAtCurve.getPointAt(t, outLookAt);
}

export function sampleRoomWalkPose(
  roomId: string,
  progress: number,
  outPosition: THREE.Vector3,
  outLookAt: THREE.Vector3,
  layout: MuseumLayout = MUSEUM_LAYOUT
): boolean {
  const room = getComputedRoomById(roomId, layout);
  if (!room) return false;

  const path = buildRoomWalkPath(room);
  const t = clampUnit(progress);
  path.positionCurve.getPointAt(t, outPosition);
  path.lookAtCurve.getPointAt(t, outLookAt);
  return true;
}

export function sampleTransitionPose(
  path: HubToRoomTransitionPath,
  normalizedTime: number,
  outPosition: THREE.Vector3,
  outLookAt: THREE.Vector3
): void {
  const t = clampUnit(normalizedTime);
  const eased = cubicInOut(t);
  path.positionCurve.getPointAt(eased, outPosition);
  path.lookAtCurve.getPointAt(eased, outLookAt);
  outPosition.y += computeWalkHeadBob(t);
}

export function getExhibitFocusPose(
  exhibitId: string,
  outPosition: THREE.Vector3,
  outLookAt: THREE.Vector3,
  layout: MuseumLayout = MUSEUM_LAYOUT
): boolean {
  const exhibit = getComputedExhibitById(exhibitId, layout);
  if (!exhibit) return false;
  outPosition.set(...exhibit.inspectCameraPos);
  outLookAt.set(...exhibit.inspectLookAt);
  return true;
}

export function sampleCameraPose(
  progress: number,
  outPosition: THREE.Vector3,
  outLookAt: THREE.Vector3
): void {
  sampleExteriorToHubPose(progress, outPosition, outLookAt, MUSEUM_LAYOUT);
}

export function getRoomFocusProgress(roomId: string): number {
  return getComputedRoomById(roomId, MUSEUM_LAYOUT) ? 0 : 0;
}
