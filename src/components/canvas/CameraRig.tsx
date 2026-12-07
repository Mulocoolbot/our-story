'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  type HubToRoomTransitionPath,
  buildHubToRoomPath,
  buildRoomToHubPath,
  getExhibitFocusPose,
  sampleExteriorToHubPose,
  sampleRoomWalkPose,
  sampleTransitionPose,
} from '@/lib/cameraPath';
import { MUSEUM_LAYOUT, getComputedRoomById } from '@/lib/roomLayout';
import { useMuseumStore } from '@/store/useMuseumStore';

const ROOM_MAX_YAW = 1.35;
const EXTERIOR_HUB_MAX_YAW = 0.75;
const MAX_PITCH = 0.42;
const DRAG_THRESHOLD_PX = 6;
const DRAG_SENSITIVITY_MOUSE = 0.0032;
const DRAG_SENSITIVITY_TOUCH = 0.0044;
const METERS_PER_WHEEL_PX = 0.014;
const DEFAULT_WALK_SPAN = 20.3;

interface ActiveTransitionState {
  kind: 'enter-room' | 'return-hub';
  roomId: string | null;
  path: HubToRoomTransitionPath;
  elapsed: number;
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

export function CameraRig() {
  const { camera, gl } = useThree();

  // Look-around interaction state kept in refs for 60 FPS updates without React re-renders
  const targetYawRef = useRef(0);
  const targetPitchRef = useRef(0);
  const currentYawRef = useRef(0);
  const currentPitchRef = useRef(0);
  const isDraggingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const dragDistanceRef = useRef(0);
  const suppressNextClickRef = useRef(false);

  // Pre-allocated math scratch objects (zero allocations inside useFrame)
  const basePositionRef = useRef(new THREE.Vector3(0, 1.75, 19.5));
  const baseLookAtRef = useRef(new THREE.Vector3(0, 1.65, 6.0));
  const smoothedPositionRef = useRef(new THREE.Vector3(0, 1.75, 19.5));
  const smoothedLookAtRef = useRef(new THREE.Vector3(0, 1.65, 6.0));
  const lookMatrixRef = useRef(new THREE.Matrix4());
  const baseQuatRef = useRef(new THREE.Quaternion());
  const baseEulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const finalEulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const upVectorRef = useRef(new THREE.Vector3(0, 1, 0));

  const transitionRef = useRef<ActiveTransitionState | null>(null);
  const wasInspectingRef = useRef(false);
  const returnBlendRemainingRef = useRef(0);

  useEffect(() => {
    const { exteriorProgress } = useMuseumStore.getState();
    sampleExteriorToHubPose(
      exteriorProgress,
      basePositionRef.current,
      baseLookAtRef.current
    );
    smoothedPositionRef.current.copy(basePositionRef.current);
    smoothedLookAtRef.current.copy(baseLookAtRef.current);
    camera.position.copy(smoothedPositionRef.current);
    camera.lookAt(smoothedLookAtRef.current);
  }, [camera]);

  useEffect(() => {
    const domElement = gl.domElement;

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;

      const { navigationMode, inspectedExhibitId } = useMuseumStore.getState();
      if (navigationMode === 'transitioning' || inspectedExhibitId !== null) {
        return;
      }

      isDraggingRef.current = true;
      activePointerIdRef.current = event.pointerId;
      lastPointerRef.current = { x: event.clientX, y: event.clientY };
      dragDistanceRef.current = 0;
      suppressNextClickRef.current = false;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!isDraggingRef.current) return;
      if (
        activePointerIdRef.current !== null &&
        event.pointerId !== activePointerIdRef.current
      ) {
        return;
      }

      const { navigationMode, inspectedExhibitId } = useMuseumStore.getState();
      if (navigationMode === 'transitioning' || inspectedExhibitId !== null) {
        isDraggingRef.current = false;
        activePointerIdRef.current = null;
        if (document.body.style.cursor === 'grabbing') {
          document.body.style.cursor = 'auto';
        }
        return;
      }

      const dx = event.clientX - lastPointerRef.current.x;
      const dy = event.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: event.clientX, y: event.clientY };

      const stepDistance = Math.hypot(dx, dy);
      dragDistanceRef.current += stepDistance;

      if (dragDistanceRef.current > DRAG_THRESHOLD_PX) {
        suppressNextClickRef.current = true;
        if (document.body.style.cursor !== 'grabbing') {
          document.body.style.cursor = 'grabbing';
        }
      }

      const sensitivity =
        event.pointerType === 'touch'
          ? DRAG_SENSITIVITY_TOUCH
          : DRAG_SENSITIVITY_MOUSE;
      const maxYaw =
        navigationMode === 'room' ? ROOM_MAX_YAW : EXTERIOR_HUB_MAX_YAW;

      targetYawRef.current = THREE.MathUtils.clamp(
        targetYawRef.current + dx * sensitivity,
        -maxYaw,
        maxYaw
      );
      targetPitchRef.current = THREE.MathUtils.clamp(
        targetPitchRef.current + dy * sensitivity,
        -MAX_PITCH,
        MAX_PITCH
      );
    };

    const onPointerUp = (event: PointerEvent) => {
      if (
        activePointerIdRef.current !== null &&
        event.pointerId !== activePointerIdRef.current
      ) {
        return;
      }
      isDraggingRef.current = false;
      activePointerIdRef.current = null;
      if (document.body.style.cursor === 'grabbing') {
        document.body.style.cursor = 'auto';
      }
    };

    const onClickCapture = (event: MouseEvent) => {
      if (!suppressNextClickRef.current) return;
      suppressNextClickRef.current = false;
      event.stopPropagation();
      event.stopImmediatePropagation();
      event.preventDefault();
    };

    const onWheel = (event: WheelEvent) => {
      const state = useMuseumStore.getState();
      if (
        state.inspectedExhibitId !== null ||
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

      if (state.navigationMode === 'room' && state.activeRoomId) {
        const room = getComputedRoomById(state.activeRoomId, MUSEUM_LAYOUT);
        const span = room
          ? Math.max(8, Math.abs(room.cameraStartZ - room.cameraEndZ))
          : DEFAULT_WALK_SPAN;
        const deltaProgress = (deltaY * METERS_PER_WHEEL_PX) / span;
        state.setRoomScrollProgress(state.roomScrollProgress + deltaProgress);
      } else {
        const deltaProgress =
          (deltaY * METERS_PER_WHEEL_PX) / DEFAULT_WALK_SPAN;
        state.setExteriorProgress(state.exteriorProgress + deltaProgress);
      }
    };

    const unsubscribeStore = useMuseumStore.subscribe((state, prevState) => {
      if (
        (state.inspectedExhibitId !== null &&
          prevState.inspectedExhibitId === null) ||
        (state.navigationMode === 'transitioning' &&
          prevState.navigationMode !== 'transitioning')
      ) {
        targetYawRef.current = 0;
        targetPitchRef.current = 0;
      }
    });

    domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    domElement.addEventListener('click', onClickCapture, true);
    domElement.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      unsubscribeStore();
      domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      domElement.removeEventListener('click', onClickCapture, true);
      domElement.removeEventListener('wheel', onWheel);
      if (document.body.style.cursor === 'grabbing') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [gl]);

  useFrame((_state, delta) => {
    const safeDelta = Math.min(delta, 0.25);
    const store = useMuseumStore.getState();
    const {
      navigationMode,
      activeRoomId,
      targetRoomId,
      exteriorProgress,
      roomScrollProgress,
      inspectedExhibitId,
      arriveInRoom,
      finishReturnToHub,
    } = store;

    let isInspecting = false;
    let isTransitioning = false;

    if (navigationMode === 'transitioning') {
      isTransitioning = true;
      targetYawRef.current = 0;
      targetPitchRef.current = 0;

      const expectedKind = targetRoomId ? 'enter-room' : 'return-hub';
      const existing = transitionRef.current;

      if (
        !existing ||
        existing.kind !== expectedKind ||
        existing.roomId !== targetRoomId
      ) {
        if (targetRoomId) {
          const targetRoom = getComputedRoomById(targetRoomId, MUSEUM_LAYOUT);
          if (targetRoom) {
            transitionRef.current = {
              kind: 'enter-room',
              roomId: targetRoom.id,
              path: buildHubToRoomPath(targetRoom, MUSEUM_LAYOUT),
              elapsed: 0,
            };
          } else {
            finishReturnToHub();
            return;
          }
        } else {
          const currentRoom = getComputedRoomById(activeRoomId, MUSEUM_LAYOUT);
          transitionRef.current = {
            kind: 'return-hub',
            roomId: null,
            path: buildRoomToHubPath(
              currentRoom,
              smoothedPositionRef.current,
              MUSEUM_LAYOUT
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

        sampleTransitionPose(
          activeTransition.path,
          normalizedTime,
          basePositionRef.current,
          baseLookAtRef.current
        );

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

      isInspecting =
        inspectedExhibitId !== null &&
        getExhibitFocusPose(
          inspectedExhibitId,
          basePositionRef.current,
          baseLookAtRef.current
        );

      if (wasInspectingRef.current && !isInspecting) {
        returnBlendRemainingRef.current = 0.75;
      }
      wasInspectingRef.current = isInspecting;

      if (isInspecting) {
        targetYawRef.current = 0;
        targetPitchRef.current = 0;
      } else {
        if (navigationMode === 'room' && activeRoomId) {
          const sampled = sampleRoomWalkPose(
            activeRoomId,
            roomScrollProgress,
            basePositionRef.current,
            baseLookAtRef.current,
            MUSEUM_LAYOUT
          );
          if (!sampled) {
            sampleExteriorToHubPose(
              exteriorProgress,
              basePositionRef.current,
              baseLookAtRef.current,
              MUSEUM_LAYOUT
            );
          }
        } else {
          sampleExteriorToHubPose(
            exteriorProgress,
            basePositionRef.current,
            baseLookAtRef.current,
            MUSEUM_LAYOUT
          );
          targetYawRef.current = THREE.MathUtils.clamp(
            targetYawRef.current,
            -EXTERIOR_HUB_MAX_YAW,
            EXTERIOR_HUB_MAX_YAW
          );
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
        ? 4.8
        : returnBlendRemainingRef.current > 0
          ? 4.4
          : 6.2;
    const poseAlpha = 1 - Math.exp(-poseRate * safeDelta);

    smoothedPositionRef.current.lerp(basePositionRef.current, poseAlpha);
    smoothedLookAtRef.current.lerp(baseLookAtRef.current, poseAlpha);

    const lookAroundRate = isTransitioning || isInspecting ? 6.5 : 10.0;
    const lookAroundAlpha = 1 - Math.exp(-lookAroundRate * safeDelta);

    currentYawRef.current = THREE.MathUtils.lerp(
      currentYawRef.current,
      targetYawRef.current,
      lookAroundAlpha
    );
    currentPitchRef.current = THREE.MathUtils.lerp(
      currentPitchRef.current,
      targetPitchRef.current,
      lookAroundAlpha
    );

    camera.position.copy(smoothedPositionRef.current);

    lookMatrixRef.current.lookAt(
      smoothedPositionRef.current,
      smoothedLookAtRef.current,
      upVectorRef.current
    );
    baseQuatRef.current.setFromRotationMatrix(lookMatrixRef.current);
    baseEulerRef.current.setFromQuaternion(baseQuatRef.current, 'YXZ');

    finalEulerRef.current.set(
      THREE.MathUtils.clamp(
        baseEulerRef.current.x + currentPitchRef.current,
        -1.45,
        1.45
      ),
      baseEulerRef.current.y + currentYawRef.current,
      0,
      'YXZ'
    );
    camera.quaternion.setFromEuler(finalEulerRef.current);
  });

  return null;
}
