import * as THREE from 'three';
import { DEFAULT_FLOOR } from '@/data/rooms.config';
import {
  BAY_SPACING,
  type ComputedRoom,
  MUSEUM_LAYOUT,
  type MuseumLayout,
  type Vec3,
  getComputedExhibitById,
  getComputedRoomById,
  getHubPortalPlacements,
} from '@/lib/roomLayout';
import { CAMERA_RADIUS, clampInspectPosition } from '@/lib/spatialCollision';

export const EXTERIOR_HUB_START_POS: Vec3 = [0, 1.75, 19.5];
export const EXTERIOR_HUB_END_POS: Vec3 = [0, 1.72, -0.8];
export const EYE_LEVEL_LOOK_Y = 1.65;
export const ROOM_WALK_EYE_Y = 1.68;
export const HUB_TO_ROOM_DURATION_SEC = 2.5;
export const WALK_HEAD_BOB_AMPLITUDE = 0.015;
export const WALK_HEAD_BOB_CYCLES = 4.5;

export const ROOM_ADAPTIVE_MAX_YAW = Math.PI / 2;
export const ROOM_ADAPTIVE_MAX_PITCH = 0.05;
export const STAIR_MAX_PITCH = 0.14;
export const STAIR_PITCH_GAIN = 0.45;
export const ROOM_ENTRY_ZONE_WEIGHT = 0.25;
export const ROOM_EXIT_ZONE_WEIGHT = 0.25;
export const EXHIBIT_APPROACH_END = 0.30;
export const EXHIBIT_DWELL_END = 0.72;
export const EXHIBIT_ALIGNED_MIN_YAW = 1.25;
export const STAIR_AXIS_X = 6.33;

const DWELL_Z_DRIFT_HALF = 0.06;
const MIN_FRAME_STEP_BACK_X = 0.9;
const MAX_FRAME_STEP_BACK_X = 1.38;
const WALL_STEP_BACK_SAFETY_MARGIN = 0.78;

const MIN_TRANSITION_DURATION_SEC = 2.2;
const MAX_TRANSITION_DURATION_SEC = 2.8;
const TRANSITION_WALK_SPEED = 8.5;
const MIN_SEPARATION = 0.05;
const INSPECT_MAX_PITCH = 0.35;

export interface ArcLengthCameraPath {
  positionCurve: THREE.CatmullRomCurve3;
  lookAtCurve: THREE.CatmullRomCurve3;
  arcLength: number;
}

export interface HubToRoomTransitionPath extends ArcLengthCameraPath {
  duration: number;
  roomId: string | null;
  kind: 'enter-room' | 'return-hub';
}

export interface CameraPose {
  position: THREE.Vector3;
  yaw: number;
  pitch: number;
}

export interface RoomCameraPose extends CameraPose {
  nearestExhibitId: string | null;
  isExhibitAligned: boolean;
}

const exteriorHubPathCache = new WeakMap<MuseumLayout, ArcLengthCameraPath>();
const roomWalkPathCache = new WeakMap<ComputedRoom, ArcLengthCameraPath>();
const _scratchTangent = new THREE.Vector3();

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function quinticSmoothstep(u: number): number {
  const x = clampUnit(u);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export function normalizeAngle(angle: number): number {
  let a = (angle + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

export function shortestAngleDelta(from: number, to: number): number {
  return normalizeAngle(to - from);
}

export function computeStairTiltPitch(
  deltaY: number,
  deltaHoriz: number
): number {
  if (Math.abs(deltaY) <= 1e-4) {
    return 0;
  }
  return THREE.MathUtils.clamp(
    Math.atan2(deltaY, Math.max(0.001, deltaHoriz)) * STAIR_PITCH_GAIN,
    -STAIR_MAX_PITCH,
    STAIR_MAX_PITCH
  );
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

function resolveFloor1HubPortalX(
  room: ComputedRoom,
  layout: MuseumLayout
): number {
  const floor1Wings = layout.wings.filter((w) => w.floor === DEFAULT_FLOOR);
  const idx = floor1Wings.findIndex((w) => w.id === room.id);
  if (idx < 0) return 0;
  const { xs } = getHubPortalPlacements(floor1Wings.length);
  return xs[idx] ?? 0;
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
      new THREE.Vector3(0, startPos[1], startPos[2]),
      new THREE.Vector3(0, 1.73, 12.8),
      new THREE.Vector3(0, 1.72, 6.0),
      new THREE.Vector3(0, endPos[1], endPos[2]),
    ],
    false,
    'centripetal'
  );

  const lookAtCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, startPos[1], startPos[2] - 8.0),
      new THREE.Vector3(0, 1.73, 4.8),
      new THREE.Vector3(0, 1.72, -2.0),
      new THREE.Vector3(0, endPos[1], endPos[2] - 8.0),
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

export function sampleExteriorToHubCameraPose(
  progress: number,
  outPosition: THREE.Vector3 = new THREE.Vector3(),
  layout: MuseumLayout = MUSEUM_LAYOUT
): CameraPose {
  const path = buildExteriorToHubPath(layout);
  const t = clampUnit(progress);
  path.positionCurve.getPointAt(t, outPosition);
  return {
    position: outPosition,
    yaw: 0,
    pitch: 0,
  };
}

export function buildRoomWalkPath(room: ComputedRoom): ArcLengthCameraPath {
  const cached = roomWalkPathCache.get(room);
  if (cached) return cached;

  const eyeY = room.floorElevationY + ROOM_WALK_EYE_Y;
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
      new THREE.Vector3(room.centerX, eyeY, room.cameraStartZ - 6.0),
      new THREE.Vector3(room.centerX, eyeY, midZ - 6.0),
      new THREE.Vector3(room.centerX, eyeY, room.cameraEndZ - 6.0),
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
  const targetEyeY = room.floorElevationY + ROOM_WALK_EYE_Y;
  const doorway = room.doorwayWaypoint;

  const rawPoints: THREE.Vector3[] = [
    new THREE.Vector3(hubPos[0], hubPos[1], hubPos[2]),
  ];

  if (room.floor >= 2) {
    rawPoints.push(
      new THREE.Vector3(3.6, 1.72, -2.6),
      new THREE.Vector3(STAIR_AXIS_X, 1.72, -5.2),
      new THREE.Vector3(
        STAIR_AXIS_X,
        1.72 + room.floorElevationY * 0.55,
        -7.2
      ),
      new THREE.Vector3(STAIR_AXIS_X, targetEyeY, -9.0),
      new THREE.Vector3(STAIR_AXIS_X - 0.08, targetEyeY, -10.4),
      new THREE.Vector3(STAIR_AXIS_X - 0.15, targetEyeY, -11.4),
      new THREE.Vector3(room.centerX, targetEyeY, -12.3),
      new THREE.Vector3(doorway[0], targetEyeY, doorway[2]),
      new THREE.Vector3(room.centerX, targetEyeY, room.cameraStartZ)
    );
  } else {
    const portalX = resolveFloor1HubPortalX(room, layout);
    const detourSign =
      portalX < -0.5 ? -1 : portalX > 0.5 ? 1 : room.centerX < 0 ? -1 : 1;
    const bypassX = Math.abs(portalX) >= 3.0 ? portalX : detourSign * 3.1;

    rawPoints.push(
      new THREE.Vector3(bypassX, 1.72, -4.5),
      new THREE.Vector3(portalX, 1.72, -8.4),
      new THREE.Vector3(portalX, 1.72, -11.6),
      new THREE.Vector3(room.centerX, targetEyeY, -12.4),
      new THREE.Vector3(doorway[0], targetEyeY, doorway[2]),
      new THREE.Vector3(room.centerX, targetEyeY, room.cameraStartZ)
    );
  }

  const positionPoints = dedupeClosePoints(rawPoints);
  const positionCurve = new THREE.CatmullRomCurve3(
    positionPoints,
    false,
    'centripetal'
  );
  const lookAtCurve = new THREE.CatmullRomCurve3(
    positionPoints.map((p) => new THREE.Vector3(p.x, p.y, p.z - 2.0)),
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
    kind: 'enter-room',
  };
}

export function buildRoomToHubPath(
  room: ComputedRoom | undefined,
  fromPosition: THREE.Vector3,
  layout: MuseumLayout = MUSEUM_LAYOUT
): HubToRoomTransitionPath {
  const hubPos = layout.hub.cameraPos ?? EXTERIOR_HUB_END_POS;
  const rawPoints: THREE.Vector3[] = [
    new THREE.Vector3(fromPosition.x, fromPosition.y, fromPosition.z),
  ];

  if (room) {
    const targetEyeY = room.floorElevationY + ROOM_WALK_EYE_Y;
    const doorway = room.doorwayWaypoint;

    if (fromPosition.z < room.cameraStartZ - 0.5) {
      rawPoints.push(
        new THREE.Vector3(room.centerX, targetEyeY, room.cameraStartZ)
      );
    }

    rawPoints.push(
      new THREE.Vector3(doorway[0], targetEyeY, doorway[2]),
      new THREE.Vector3(room.centerX, targetEyeY, -12.4)
    );

    if (room.floor >= 2) {
      rawPoints.push(
        new THREE.Vector3(STAIR_AXIS_X - 0.15, targetEyeY, -11.4),
        new THREE.Vector3(STAIR_AXIS_X - 0.08, targetEyeY, -10.4),
        new THREE.Vector3(STAIR_AXIS_X, targetEyeY, -9.0),
        new THREE.Vector3(
          STAIR_AXIS_X,
          1.72 + room.floorElevationY * 0.55,
          -7.2
        ),
        new THREE.Vector3(STAIR_AXIS_X, 1.72, -5.2),
        new THREE.Vector3(3.6, 1.72, -2.6)
      );
    } else {
      const portalX = resolveFloor1HubPortalX(room, layout);
      const detourSign =
        portalX < -0.5 ? -1 : portalX > 0.5 ? 1 : room.centerX < 0 ? -1 : 1;
      const bypassX = Math.abs(portalX) >= 3.0 ? portalX : detourSign * 3.1;

      rawPoints.push(
        new THREE.Vector3(portalX, 1.72, -11.6),
        new THREE.Vector3(portalX, 1.72, -8.4),
        new THREE.Vector3(bypassX, 1.72, -4.5)
      );
    }
  } else {
    const sideSign = fromPosition.x < 0 ? -1 : 1;
    rawPoints.push(
      new THREE.Vector3(sideSign * 4.4, 1.72, -11.6),
      new THREE.Vector3(sideSign * 4.4, 1.72, -8.4),
      new THREE.Vector3(sideSign * 3.1, 1.72, -4.5)
    );
  }

  rawPoints.push(new THREE.Vector3(hubPos[0], hubPos[1], hubPos[2]));

  const positionPoints = dedupeClosePoints(rawPoints);
  const positionCurve = new THREE.CatmullRomCurve3(
    positionPoints,
    false,
    'centripetal'
  );
  const lookAtCurve = new THREE.CatmullRomCurve3(
    positionPoints.map((p) => new THREE.Vector3(p.x, p.y, p.z + 2.0)),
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
    kind: 'return-hub',
  };
}

export function sampleTransitionCameraPose(
  path: HubToRoomTransitionPath,
  normalizedTime: number,
  outPosition: THREE.Vector3 = new THREE.Vector3()
): CameraPose {
  const t = clampUnit(normalizedTime);
  const eased = cubicInOut(t);

  path.positionCurve.getPointAt(eased, outPosition);
  outPosition.y += computeWalkHeadBob(t);

  path.positionCurve.getTangentAt(eased, _scratchTangent);
  const horiz = Math.hypot(_scratchTangent.x, _scratchTangent.z);
  const pitch = computeStairTiltPitch(_scratchTangent.y, horiz);
  const tangentYaw = Math.atan2(-_scratchTangent.x, -_scratchTangent.z);

  let yaw = tangentYaw;
  if (path.kind === 'return-hub') {
    const settle = quinticSmoothstep((eased - 0.65) / 0.35);
    yaw = normalizeAngle(
      tangentYaw + shortestAngleDelta(tangentYaw, 0) * settle
    );
  }

  return {
    position: outPosition,
    yaw,
    pitch,
  };
}

export function sampleRoomCameraPose(
  room: ComputedRoom,
  progress: number,
  outPosition: THREE.Vector3 = new THREE.Vector3()
): RoomCameraPose {
  const t = clampUnit(progress);
  const y = room.floorElevationY + ROOM_WALK_EYE_Y;
  const count = room.exhibits.length;

  if (count === 0) {
    const z = THREE.MathUtils.lerp(room.cameraStartZ, room.cameraEndZ, t);
    outPosition.set(room.centerX, y, z);
    return {
      position: outPosition,
      yaw: 0,
      pitch: 0,
      nearestExhibitId: null,
      isExhibitAligned: false,
    };
  }

  const totalWeight = ROOM_ENTRY_ZONE_WEIGHT + count + ROOM_EXIT_ZONE_WEIGHT;
  const entryEnd = ROOM_ENTRY_ZONE_WEIGHT / totalWeight;
  const segmentSpan = 1 / totalWeight;
  const exitStart = entryEnd + count * segmentSpan;

  const entryHandOffZ = THREE.MathUtils.lerp(
    room.cameraStartZ,
    room.exhibits[0].position[2],
    0.42
  );
  const exitHandOffZ = THREE.MathUtils.lerp(
    room.exhibits[count - 1].position[2],
    room.cameraEndZ,
    0.55
  );

  if (t < entryEnd) {
    const entryPhase = quinticSmoothstep(entryEnd > 0 ? t / entryEnd : 1);
    const z = THREE.MathUtils.lerp(room.cameraStartZ, entryHandOffZ, entryPhase);
    outPosition.set(room.centerX, y, z);
    const firstExhibit = room.exhibits[0];
    const nearestExhibitId =
      Math.abs(z - firstExhibit.centerAxisZ) <= BAY_SPACING * 0.55
        ? firstExhibit.id
        : null;

    return {
      position: outPosition,
      yaw: 0,
      pitch: 0,
      nearestExhibitId,
      isExhibitAligned: false,
    };
  }

  if (t >= exitStart) {
    const exitPhase = quinticSmoothstep(
      clampUnit((t - exitStart) / Math.max(1e-6, 1 - exitStart))
    );
    const z = THREE.MathUtils.lerp(exitHandOffZ, room.cameraEndZ, exitPhase);
    outPosition.set(room.centerX, y, z);
    const lastExhibit = room.exhibits[count - 1];
    const nearestExhibitId =
      Math.abs(z - lastExhibit.centerAxisZ) <= BAY_SPACING * 0.55
        ? lastExhibit.id
        : null;

    return {
      position: outPosition,
      yaw: 0,
      pitch: 0,
      nearestExhibitId,
      isExhibitAligned: false,
    };
  }

  const index = Math.min(
    count - 1,
    Math.max(0, Math.floor((t - entryEnd) / segmentSpan))
  );
  const u = clampUnit((t - (entryEnd + index * segmentSpan)) / segmentSpan);
  const exhibit = room.exhibits[index];

  const zFocus = exhibit.position[2];
  const zIn =
    index === 0
      ? entryHandOffZ
      : (room.exhibits[index - 1].position[2] + zFocus) * 0.5;
  const zOut =
    index === count - 1
      ? exitHandOffZ
      : (zFocus + room.exhibits[index + 1].position[2]) * 0.5;

  const driftSign = Math.sign(zOut - zIn) || -1;
  const driftHalf = Math.min(
    DWELL_Z_DRIFT_HALF,
    Math.abs(zIn - zFocus) * 0.25,
    Math.abs(zOut - zFocus) * 0.25
  );
  const zDwellStart = zFocus - driftSign * driftHalf;
  const zDwellEnd = zFocus + driftSign * driftHalf;

  let z: number;
  let focusWeight: number;
  let inDwellPlateau = false;

  if (u < EXHIBIT_APPROACH_END) {
    const eased = quinticSmoothstep(u / EXHIBIT_APPROACH_END);
    z = THREE.MathUtils.lerp(zIn, zDwellStart, eased);
    focusWeight = eased;
  } else if (u <= EXHIBIT_DWELL_END) {
    const phase =
      (u - EXHIBIT_APPROACH_END) / (EXHIBIT_DWELL_END - EXHIBIT_APPROACH_END);
    z = THREE.MathUtils.lerp(zDwellStart, zDwellEnd, quinticSmoothstep(phase));
    focusWeight = 1;
    inDwellPlateau = true;
  } else {
    const eased = quinticSmoothstep(
      (u - EXHIBIT_DWELL_END) / (1 - EXHIBIT_DWELL_END)
    );
    z = THREE.MathUtils.lerp(zDwellEnd, zOut, eased);
    focusWeight = 1 - eased;
  }

  const sideSign = exhibit.side === 'left' ? 1 : -1;
  const yaw = sideSign * ROOM_ADAPTIVE_MAX_YAW * focusWeight;

  const desiredStepBack = THREE.MathUtils.clamp(
    exhibit.dimensions.width * 0.48,
    MIN_FRAME_STEP_BACK_X,
    MAX_FRAME_STEP_BACK_X
  );
  const maxSafeStepBack = Math.max(
    0,
    room.width / 2 - CAMERA_RADIUS - WALL_STEP_BACK_SAFETY_MARGIN
  );
  const stepBack = Math.min(desiredStepBack, maxSafeStepBack) * focusWeight;
  const x = room.centerX + sideSign * stepBack;

  outPosition.set(x, y, z);

  const frameHoriz = Math.hypot(
    exhibit.position[0] - x,
    exhibit.position[2] - z
  );
  const rawPitch =
    Math.atan2(exhibit.position[1] - y, Math.max(0.5, frameHoriz)) * focusWeight;
  const pitch = THREE.MathUtils.clamp(
    rawPitch,
    -ROOM_ADAPTIVE_MAX_PITCH,
    ROOM_ADAPTIVE_MAX_PITCH
  );

  const isExhibitAligned =
    inDwellPlateau && Math.abs(yaw) > EXHIBIT_ALIGNED_MIN_YAW;

  return {
    position: outPosition,
    yaw,
    pitch,
    nearestExhibitId: exhibit.id,
    isExhibitAligned,
  };
}

export function getExhibitFocusCameraPose(
  exhibitId: string,
  outPosition: THREE.Vector3 = new THREE.Vector3(),
  layout: MuseumLayout = MUSEUM_LAYOUT
): CameraPose | null {
  const exhibit = getComputedExhibitById(exhibitId, layout);
  if (!exhibit) return null;

  outPosition.set(...exhibit.inspectCameraPos);

  const roomVolume = layout.spatialBounds.walkableVolumes.find(
    (v) => v.zoneId === exhibit.roomId
  );
  if (roomVolume) {
    clampInspectPosition(
      outPosition,
      roomVolume,
      layout.spatialBounds,
      outPosition
    );
  }

  const dx = exhibit.inspectLookAt[0] - outPosition.x;
  const dy = exhibit.inspectLookAt[1] - outPosition.y;
  const dz = exhibit.inspectLookAt[2] - outPosition.z;
  const horiz = Math.hypot(dx, dz);

  return {
    position: outPosition,
    yaw: Math.atan2(-dx, -dz),
    pitch: THREE.MathUtils.clamp(
      Math.atan2(dy, Math.max(0.001, horiz)),
      -INSPECT_MAX_PITCH,
      INSPECT_MAX_PITCH
    ),
  };
}

export function sampleExteriorToHubPose(
  progress: number,
  outPosition: THREE.Vector3,
  outLookAt: THREE.Vector3,
  layout: MuseumLayout = MUSEUM_LAYOUT
): void {
  sampleExteriorToHubCameraPose(progress, outPosition, layout);
  outLookAt.set(outPosition.x, outPosition.y, outPosition.z - 8.0);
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

  const pose = sampleRoomCameraPose(room, progress, outPosition);
  const lookDist = 6.0;
  outLookAt.set(
    outPosition.x - Math.sin(pose.yaw) * lookDist,
    outPosition.y + Math.sin(pose.pitch) * lookDist,
    outPosition.z - Math.cos(pose.yaw) * lookDist
  );
  return true;
}

export function sampleTransitionPose(
  path: HubToRoomTransitionPath,
  normalizedTime: number,
  outPosition: THREE.Vector3,
  outLookAt: THREE.Vector3
): void {
  const pose = sampleTransitionCameraPose(path, normalizedTime, outPosition);
  const lookDist = 4.0;
  outLookAt.set(
    outPosition.x - Math.sin(pose.yaw) * lookDist,
    outPosition.y + Math.sin(pose.pitch) * lookDist,
    outPosition.z - Math.cos(pose.yaw) * lookDist
  );
}

export function getExhibitFocusPose(
  exhibitId: string,
  outPosition: THREE.Vector3,
  outLookAt: THREE.Vector3,
  layout: MuseumLayout = MUSEUM_LAYOUT
): boolean {
  const exhibit = getComputedExhibitById(exhibitId, layout);
  if (!exhibit) return false;

  const pose = getExhibitFocusCameraPose(exhibitId, outPosition, layout);
  if (!pose) return false;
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
