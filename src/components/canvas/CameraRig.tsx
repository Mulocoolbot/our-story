'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getExhibitFocusPose, sampleCameraPose } from '@/lib/cameraPath';
import { useMuseumStore } from '@/store/useMuseumStore';

export function CameraRig() {
  const { camera } = useThree();

  const targetPosition = useRef(new THREE.Vector3(0, 1.68, 3.8));
  const targetLookAt = useRef(new THREE.Vector3(0, 1.85, -4.8));
  const currentLookAt = useRef(new THREE.Vector3(0, 1.85, -4.8));

  useEffect(() => {
    sampleCameraPose(0, targetPosition.current, targetLookAt.current);
    camera.position.copy(targetPosition.current);
    currentLookAt.current.copy(targetLookAt.current);
    camera.lookAt(currentLookAt.current);
  }, [camera]);

  useFrame((_state, delta) => {
    const { scrollProgress, inspectedExhibitId } = useMuseumStore.getState();

    const isInspecting =
      inspectedExhibitId !== null &&
      getExhibitFocusPose(
        inspectedExhibitId,
        targetPosition.current,
        targetLookAt.current
      );

    if (!isInspecting) {
      sampleCameraPose(scrollProgress, targetPosition.current, targetLookAt.current);
    }

    const dampingRate = isInspecting ? 4.4 : 4.8;
    const damping = 1 - Math.exp(-dampingRate * Math.min(delta, 0.25));
    camera.position.lerp(targetPosition.current, damping);
    currentLookAt.current.lerp(targetLookAt.current, damping);
    camera.lookAt(currentLookAt.current);
  });

  return null;
}
