'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getExhibitFocusPose, sampleCameraPose } from '@/lib/cameraPath';
import { useMuseumStore } from '@/store/useMuseumStore';

export function CameraRig() {
  const { camera } = useThree();

  const targetPosition = useRef(new THREE.Vector3(0, 1.72, -1.4));
  const targetLookAt = useRef(new THREE.Vector3(0, 2.55, -9.77));
  const currentLookAt = useRef(new THREE.Vector3(0, 2.55, -9.77));
  const wasInspecting = useRef(false);
  const returnBlendRemaining = useRef(0);

  useEffect(() => {
    sampleCameraPose(0, targetPosition.current, targetLookAt.current);
    camera.position.copy(targetPosition.current);
    currentLookAt.current.copy(targetLookAt.current);
    camera.lookAt(currentLookAt.current);
  }, [camera]);

  useFrame((_state, delta) => {
    const safeDelta = Math.min(delta, 0.25);
    const { scrollProgress, inspectedExhibitId } = useMuseumStore.getState();

    const isInspecting =
      inspectedExhibitId !== null &&
      getExhibitFocusPose(
        inspectedExhibitId,
        targetPosition.current,
        targetLookAt.current
      );

    if (wasInspecting.current && !isInspecting) {
      returnBlendRemaining.current = 0.75;
    }
    wasInspecting.current = isInspecting;

    if (!isInspecting) {
      sampleCameraPose(
        scrollProgress,
        targetPosition.current,
        targetLookAt.current
      );
      if (returnBlendRemaining.current > 0) {
        returnBlendRemaining.current = Math.max(
          0,
          returnBlendRemaining.current - safeDelta
        );
      }
    }

    const dampingRate = isInspecting
      ? 4.5
      : returnBlendRemaining.current > 0
        ? 4.2
        : 5.2;
    const damping = 1 - Math.exp(-dampingRate * safeDelta);
    camera.position.lerp(targetPosition.current, damping);
    currentLookAt.current.lerp(targetLookAt.current, damping);
    camera.lookAt(currentLookAt.current);
  });

  return null;
}
