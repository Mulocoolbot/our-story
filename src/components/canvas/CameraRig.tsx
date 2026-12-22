'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  EXHIBIT_ALIGNED_MIN_YAW,
  type HubToRoomTransitionPath,
  buildHubToRoomPath,
  buildRoomToHubPath,
  getExhibitFocusCameraPose,
  normalizeAngle,
  sampleExteriorToHubCameraPose,
  sampleRoomCameraPose,
  sampleTransitionCameraPose,
  shortestAngleDelta,
} from '@/lib/cameraPath';
import { audioManager } from '@/lib/audioManager';
import { getComputedRoomById } from '@/lib/roomLayout';
import { resolveCameraCollision } from '@/lib/spatialCollision';
import { useMuseumStore } from '@/store/useMuseumStore';

const TAP_MAX_DISTANCE_PX = 8;
const METERS_PER_WHEEL_PX = 0.014;
const TOUCH_METERS_PER_PX = 0.032;
const TOUCH_INERTIA_DECAY = 5.5;
const TOUCH_MAX_VELOCITY = 1.8;
const DEFAULT_WALK_SPAN = 20.3;

const ROOM_WHEEL_BASE_STEP = 0.00215;
const ROOM_TOUCH_BASE_STEP = 0.0022;
const ROOM_ANGLE_DAMPING_RATE = 5.5;
const DESKTOP_FOV = 48;
const PORTRAIT_MAX_FOV = 65;
const LANDSCAPE_ASPECT_THRESHOLD = 1.0;
const NARROW_PORTRAIT_ASPECT = 0.46;
const FOV_DAMPING_RATE = 6.5;

interface ActiveTransitionState {
  kind: 'enter-room' | 'return-hub';
  roomId: string | null;
  path: HubToRoomTransitionPath;
  elapsed: number;
}

interface ActiveTouchState {
  pointerId: number;
  startX: number;
  startY: number;
  lastY: number;
  lastTime: number;
}

function normalizeWheelDeltaY(event: WheelEvent): number {
  let delta = event.deltaY;
  if (event.deltaMode === 1) {
    delta *= 32;
  } else if (event.deltaMode === 2) {
    delta *= window.innerHeight || 800;
  }
  return THREE.MathUtils.clamp(delta, -240, 240);
}

function isLenisManagingRunway(): boolean {
  if (typeof document === 'undefined') return false;
  return (
    document.documentElement.classList.contains('lenis') &&
    document.documentElement.scrollHeight > window.innerHeight + 16
  );
}

function computeResponsiveFov(width: number, height: number): number {
  const aspect = width / Math.max(1, height);
  if (aspect >= LANDSCAPE_ASPECT_THRESHOLD) {
    return DESKTOP_FOV;
  }
  const u = THREE.MathUtils.clamp(
    (LANDSCAPE_ASPECT_THRESHOLD - aspect) /
      (LANDSCAPE_ASPECT_THRESHOLD - NARROW_PORTRAIT_ASPECT),
    0,
    1
  );
  const s = u * u * u * (u * (u * 6 - 15) + 10);
  return THREE.MathUtils.lerp(DESKTOP_FOV, PORTRAIT_MAX_FOV, s);
}

function syncCameraResponsiveFov(
  targetCamera: THREE.Camera,
  width: number,
  height: number,
  safeDelta?: number
): void {
  if (!(targetCamera instanceof THREE.PerspectiveCamera)) {
    return;
  }
  const targetFov = computeResponsiveFov(width, height);
  const fovDiff = Math.abs(targetCamera.fov - targetFov);
  if (fovDiff <= 0) {
    return;
  }

  if (safeDelta === undefined || fovDiff <= 0.02) {
    targetCamera.fov = targetFov;
  } else {
    const fovAlpha = 1 - Math.exp(-FOV_DAMPING_RATE * safeDelta);
    targetCamera.fov = THREE.MathUtils.lerp(
      targetCamera.fov,
      targetFov,
      fovAlpha
    );
  }
  targetCamera.updateProjectionMatrix();
}

function computeScrollProgressDelta(
  inputDelta: number,
  kind: 'wheel' | 'touch'
): number {
  const state = useMuseumStore.getState();
  if (state.navigationMode === 'room' && state.activeRoomId) {
    const room = getComputedRoomById(state.activeRoomId, state.layout);
    const speedFactor = 1 / Math.max(1, (room?.exhibits.length ?? 1) * 1.9);
    const baseStep =
      kind === 'wheel' ? ROOM_WHEEL_BASE_STEP : ROOM_TOUCH_BASE_STEP;
    return inputDelta * baseStep * speedFactor;
  }

  const perPx = kind === 'wheel' ? METERS_PER_WHEEL_PX : TOUCH_METERS_PER_PX;
  return (inputDelta * perPx) / DEFAULT_WALK_SPAN;
}

function applyScrollProgressDelta(deltaProgress: number): boolean {
  if (deltaProgress === 0) return false;
  const state = useMuseumStore.getState();
  if (
    state.inspectedExhibitId !== null ||
    state.isWishlistBookOpen ||
    state.navigationMode === 'transitioning'
  ) {
    return false;
  }

  if (state.navigationMode === 'room' && state.activeRoomId) {
    const next = Math.min(1, Math.max(0, state.roomScrollProgress + deltaProgress));
    const moved = next !== state.roomScrollProgress;
    state.setRoomScrollProgress(next);
    return moved;
  }

  const next = Math.min(1, Math.max(0, state.exteriorProgress + deltaProgress));
  const moved = next !== state.exteriorProgress;
  state.setExteriorProgress(next);
  return moved;
}

export function CameraRig() {
  const { camera, gl } = useThree();

  // Fixed scroll-driven pose and damping refs (zero allocations inside useFrame)
  const targetPositionRef = useRef(new THREE.Vector3(0, 1.75, 19.5));
  const smoothedPositionRef = useRef(new THREE.Vector3(0, 1.75, 19.5));
  const resolvedPositionRef = useRef(new THREE.Vector3(0, 1.75, 19.5));
  const targetYawRef = useRef(0);
  const targetPitchRef = useRef(0);
  const currentYawRef = useRef(0);
  const currentPitchRef = useRef(0);

  // Mobile touch swipe + inertia refs
  const activeTouchRef = useRef<ActiveTouchState | null>(null);
  const touchVelocityRef = useRef(0);
  const suppressNextClickRef = useRef(false);

  // Transition & inspect state refs
  const transitionRef = useRef<ActiveTransitionState | null>(null);
  const wasInspectingRef = useRef(false);
  const returnBlendRemainingRef = useRef(0);

  // QA telemetry dedupe refs
  const lastReportedZoneRef = useRef<string>('exterior');
  const lastReportedClampedRef = useRef<boolean>(false);
  const lastReportedAlignedRef = useRef<boolean>(false);

  useEffect(() => {
    const { exteriorProgress, layout, setCameraTelemetry, setExhibitAligned } =
      useMuseumStore.getState();
    const initialPose = sampleExteriorToHubCameraPose(
      exteriorProgress,
      targetPositionRef.current,
      layout
    );
    const resolved = resolveCameraCollision(
      initialPose.position,
      layout.spatialBounds,
      undefined,
      resolvedPositionRef.current
    );

    smoothedPositionRef.current.copy(resolved.position);
    currentYawRef.current = initialPose.yaw;
    currentPitchRef.current = initialPose.pitch;
    targetYawRef.current = initialPose.yaw;
    targetPitchRef.current = initialPose.pitch;

    camera.position.copy(resolved.position);
    camera.rotation.set(initialPose.pitch, initialPose.yaw, 0, 'YXZ');

    const width = gl.domElement.clientWidth || window.innerWidth;
    const height = gl.domElement.clientHeight || window.innerHeight;
    syncCameraResponsiveFov(camera, width, height);

    lastReportedZoneRef.current = resolved.activeZoneId;
    lastReportedClampedRef.current = resolved.clamped;
    lastReportedAlignedRef.current = false;
    setCameraTelemetry(resolved.activeZoneId, resolved.clamped);
    setExhibitAligned(false);
  }, [camera, gl]);

  useEffect(() => {
    const domElement = gl.domElement;

    const onWheel = (event: WheelEvent) => {
      const state = useMuseumStore.getState();
      if (
        state.inspectedExhibitId !== null ||
        state.isWishlistBookOpen ||
        state.navigationMode === 'transitioning'
      ) {
        event.preventDefault();
        return;
      }

      if (isLenisManagingRunway()) {
        return;
      }

      event.preventDefault();
      const deltaY = normalizeWheelDeltaY(event);
      if (deltaY === 0) return;

      touchVelocityRef.current = 0;
      const deltaProgress = computeScrollProgressDelta(deltaY, 'wheel');
      applyScrollProgressDelta(deltaProgress);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;

      const state = useMuseumStore.getState();
      if (
        state.navigationMode === 'transitioning' ||
        state.inspectedExhibitId !== null ||
        state.isWishlistBookOpen
      ) {
        return;
      }

      activeTouchRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastY: event.clientY,
        lastTime: performance.now(),
      };
      touchVelocityRef.current = 0;
      suppressNextClickRef.current = false;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      const touch = activeTouchRef.current;
      if (!touch || event.pointerId !== touch.pointerId) return;

      const state = useMuseumStore.getState();
      if (
        state.navigationMode === 'transitioning' ||
        state.inspectedExhibitId !== null ||
        state.isWishlistBookOpen
      ) {
        activeTouchRef.current = null;
        touchVelocityRef.current = 0;
        return;
      }

      const totalDist = Math.hypot(
        event.clientX - touch.startX,
        event.clientY - touch.startY
      );
      if (totalDist > TAP_MAX_DISTANCE_PX) {
        suppressNextClickRef.current = true;
      }

      const dy = touch.lastY - event.clientY;
      const now = performance.now();
      const dtSec = Math.max(0.004, (now - touch.lastTime) / 1000);
      touch.lastY = event.clientY;
      touch.lastTime = now;

      if (!suppressNextClickRef.current || dy === 0) {
        return;
      }

      const deltaProgress = computeScrollProgressDelta(dy, 'touch');
      applyScrollProgressDelta(deltaProgress);

      const instantVelocity = THREE.MathUtils.clamp(
        deltaProgress / dtSec,
        -TOUCH_MAX_VELOCITY,
        TOUCH_MAX_VELOCITY
      );
      touchVelocityRef.current = THREE.MathUtils.lerp(
        touchVelocityRef.current,
        instantVelocity,
        0.55
      );
    };

    const onPointerUpOrCancel = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      const touch = activeTouchRef.current;
      if (!touch || event.pointerId !== touch.pointerId) return;
      activeTouchRef.current = null;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (event.cancelable) {
        event.preventDefault();
      }
    };

    const onClickCapture = (event: MouseEvent) => {
      if (!suppressNextClickRef.current) return;
      suppressNextClickRef.current = false;
      event.stopPropagation();
      event.stopImmediatePropagation();
      event.preventDefault();
    };

    const initialMode = useMuseumStore.getState().navigationMode;
    if (
      initialMode === 'exterior' ||
      initialMode === 'hub' ||
      initialMode === 'room'
    ) {
      audioManager.setAcousticZone(initialMode);
    }

    const unsubscribeStore = useMuseumStore.subscribe((state, prevState) => {
      if (
        state.navigationMode !== prevState.navigationMode &&
        (state.navigationMode === 'exterior' ||
          state.navigationMode === 'hub' ||
          state.navigationMode === 'room')
      ) {
        audioManager.setAcousticZone(state.navigationMode);
      }
      if (
        state.navigationMode === 'transitioning' &&
        prevState.navigationMode !== 'transitioning'
      ) {
        touchVelocityRef.current = 0;
        activeTouchRef.current = null;
      }
      if (
        state.inspectedExhibitId !== null &&
        prevState.inspectedExhibitId === null
      ) {
        touchVelocityRef.current = 0;
        activeTouchRef.current = null;
      }
      if (state.isWishlistBookOpen && !prevState.isWishlistBookOpen) {
        touchVelocityRef.current = 0;
        activeTouchRef.current = null;
      }
    });

    domElement.addEventListener('wheel', onWheel, { passive: false });
    domElement.addEventListener('pointerdown', onPointerDown);
    domElement.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUpOrCancel);
    window.addEventListener('pointercancel', onPointerUpOrCancel);
    domElement.addEventListener('click', onClickCapture, true);

    return () => {
      unsubscribeStore();
      domElement.removeEventListener('wheel', onWheel);
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUpOrCancel);
      window.removeEventListener('pointercancel', onPointerUpOrCancel);
      domElement.removeEventListener('click', onClickCapture, true);
    };
  }, [gl]);

  useFrame((state, delta) => {
    const safeDelta = Math.min(delta, 0.25);
    const store = useMuseumStore.getState();
    const {
      layout,
      navigationMode,
      activeRoomId,
      targetRoomId,
      inspectedExhibitId,
      isWishlistBookOpen,
      arriveInRoom,
      finishReturnToHub,
      setCameraTelemetry,
      setExhibitAligned,
    } = store;

    syncCameraResponsiveFov(
      state.camera,
      state.size.width,
      state.size.height,
      safeDelta
    );

    // Apply decaying mobile touch inertia when finger lifts
    if (
      !activeTouchRef.current &&
      navigationMode !== 'transitioning' &&
      inspectedExhibitId === null &&
      !isWishlistBookOpen &&
      Math.abs(touchVelocityRef.current) > 0.002
    ) {
      const moved = applyScrollProgressDelta(
        touchVelocityRef.current * safeDelta
      );
      if (moved) {
        touchVelocityRef.current *= Math.exp(-TOUCH_INERTIA_DECAY * safeDelta);
      } else {
        touchVelocityRef.current = 0;
      }
    } else if (!activeTouchRef.current && Math.abs(touchVelocityRef.current) <= 0.002) {
      touchVelocityRef.current = 0;
    }

    const latestState = useMuseumStore.getState();
    const currentExteriorProgress = latestState.exteriorProgress;
    const currentRoomProgress = latestState.roomScrollProgress;

    let isInspecting = false;
    let isTransitioning = false;
    let targetExhibitAligned = false;
    let preferredZoneId: string | undefined;

    if (navigationMode === 'transitioning') {
      isTransitioning = true;
      const expectedKind = targetRoomId ? 'enter-room' : 'return-hub';
      const existing = transitionRef.current;

      if (
        !existing ||
        existing.kind !== expectedKind ||
        existing.roomId !== targetRoomId
      ) {
        if (targetRoomId) {
          const targetRoom = getComputedRoomById(targetRoomId, layout);
          if (targetRoom) {
            transitionRef.current = {
              kind: 'enter-room',
              roomId: targetRoom.id,
              path: buildHubToRoomPath(targetRoom, layout),
              elapsed: 0,
            };
          } else {
            finishReturnToHub();
            return;
          }
        } else {
          const currentRoom = getComputedRoomById(activeRoomId, layout);
          transitionRef.current = {
            kind: 'return-hub',
            roomId: null,
            path: buildRoomToHubPath(
              currentRoom,
              smoothedPositionRef.current,
              layout
            ),
            elapsed: 0,
          };
        }
      }

      const activeTransition = transitionRef.current;
      if (activeTransition) {
        activeTransition.elapsed += safeDelta;
        const normalizedTime = Math.min(
          1,
          activeTransition.elapsed / activeTransition.path.duration
        );

        const pose = sampleTransitionCameraPose(
          activeTransition.path,
          normalizedTime,
          targetPositionRef.current
        );
        targetYawRef.current = pose.yaw;
        targetPitchRef.current = pose.pitch;

        if (normalizedTime >= 1) {
          const completedKind = activeTransition.kind;
          const completedRoomId = activeTransition.roomId;
          transitionRef.current = null;
          if (completedKind === 'enter-room' && completedRoomId) {
            arriveInRoom(completedRoomId);
          } else {
            finishReturnToHub();
          }
        }
      }
    } else {
      transitionRef.current = null;

      const inspectPose =
        inspectedExhibitId !== null
          ? getExhibitFocusCameraPose(
              inspectedExhibitId,
              targetPositionRef.current,
              layout
            )
          : null;

      isInspecting = inspectPose !== null;

      if (wasInspectingRef.current && !isInspecting) {
        returnBlendRemainingRef.current = 0.75;
      }
      wasInspectingRef.current = isInspecting;

      if (inspectPose) {
        targetYawRef.current = inspectPose.yaw;
        targetPitchRef.current = inspectPose.pitch;
        targetExhibitAligned = true;
        preferredZoneId = activeRoomId ?? undefined;
      } else {
        const activeRoom =
          navigationMode === 'room' && activeRoomId
            ? getComputedRoomById(activeRoomId, layout)
            : undefined;

        if (activeRoom) {
          const roomPose = sampleRoomCameraPose(
            activeRoom,
            currentRoomProgress,
            targetPositionRef.current
          );
          targetYawRef.current = roomPose.yaw;
          targetPitchRef.current = roomPose.pitch;
          targetExhibitAligned = roomPose.isExhibitAligned;
          preferredZoneId = activeRoom.id;
        } else {
          const exteriorPose = sampleExteriorToHubCameraPose(
            currentExteriorProgress,
            targetPositionRef.current,
            layout
          );
          targetYawRef.current = exteriorPose.yaw;
          targetPitchRef.current = exteriorPose.pitch;
          preferredZoneId = undefined;
        }

        if (returnBlendRemainingRef.current > 0) {
          returnBlendRemainingRef.current = Math.max(
            0,
            returnBlendRemainingRef.current - safeDelta
          );
        }
      }
    }

    const poseRate = isTransitioning
      ? 14.0
      : isInspecting
        ? 5.2
        : returnBlendRemainingRef.current > 0
          ? 4.8
          : 7.0;
    const poseAlpha = 1 - Math.exp(-poseRate * safeDelta);

    const angleRate = isTransitioning
      ? 10.0
      : isInspecting
        ? 6.2
        : ROOM_ANGLE_DAMPING_RATE;
    const angleAlpha = 1 - Math.exp(-angleRate * safeDelta);

    smoothedPositionRef.current.lerp(targetPositionRef.current, poseAlpha);
    currentYawRef.current = normalizeAngle(
      currentYawRef.current +
        shortestAngleDelta(currentYawRef.current, targetYawRef.current) *
          angleAlpha
    );
    currentPitchRef.current = normalizeAngle(
      currentPitchRef.current +
        shortestAngleDelta(currentPitchRef.current, targetPitchRef.current) *
          angleAlpha
    );

    const resolved = resolveCameraCollision(
      smoothedPositionRef.current,
      layout.spatialBounds,
      preferredZoneId,
      resolvedPositionRef.current
    );
    smoothedPositionRef.current.copy(resolved.position);
    camera.position.copy(resolved.position);
    camera.rotation.set(
      currentPitchRef.current,
      currentYawRef.current,
      0,
      'YXZ'
    );

    if (
      resolved.activeZoneId !== lastReportedZoneRef.current ||
      resolved.clamped !== lastReportedClampedRef.current
    ) {
      lastReportedZoneRef.current = resolved.activeZoneId;
      lastReportedClampedRef.current = resolved.clamped;
      setCameraTelemetry(resolved.activeZoneId, resolved.clamped);
    }

    const effectiveAligned =
      targetExhibitAligned &&
      Math.abs(currentYawRef.current) > EXHIBIT_ALIGNED_MIN_YAW;
    if (effectiveAligned !== lastReportedAlignedRef.current) {
      lastReportedAlignedRef.current = effectiveAligned;
      setExhibitAligned(effectiveAligned);
    }
  });

  return null;
}
