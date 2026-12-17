'use client';

import {
  type MutableRefObject,
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { AABB } from '@/lib/spatialCollision';
import {
  HIDE_DELAY_MS,
  type ZoneHysteresisState,
  createZoneHysteresisState,
  evaluateZoneVisibility,
  isZoneForcedVisible,
  stepZoneHysteresis,
  updateCameraFrustum,
} from '@/lib/visibilityCulling';
import { type NavigationMode, useMuseumStore } from '@/store/useMuseumStore';

export interface ZoneVisibilityContextValue {
  isActive: boolean;
  hasBeenActive: boolean;
}

export const ZoneVisibilityContext =
  createContext<ZoneVisibilityContextValue>({
    isActive: true,
    hasBeenActive: true,
  });

export function useZoneActive(): boolean {
  return useContext(ZoneVisibilityContext).isActive;
}

export function useZoneEverActivated(): boolean {
  return useContext(ZoneVisibilityContext).hasBeenActive;
}

interface RegisteredZoneConfig {
  zoneId: string;
  boundsRef: MutableRefObject<AABB>;
  groupRef: MutableRefObject<THREE.Group | null>;
  initialVisible: boolean;
  onVisibilityChange: (visible: boolean) => void;
}

interface RegisteredZoneEntry extends RegisteredZoneConfig {
  hysteresis: ZoneHysteresisState;
}

interface VisibilityRegistryContextValue {
  registerZone: (config: RegisteredZoneConfig) => void;
  unregisterZone: (zoneId: string) => void;
}

const VisibilityRegistryContext =
  createContext<VisibilityRegistryContextValue | null>(null);

export interface VisibilityManagerProps {
  children: ReactNode;
}

export function VisibilityManager({ children }: VisibilityManagerProps) {
  const frustumRef = useRef(new THREE.Frustum());
  const projScreenMatrixRef = useRef(new THREE.Matrix4());
  const zonesRef = useRef<Map<string, RegisteredZoneEntry>>(new Map());
  const lastVisibleZonesRef = useRef<string[]>([]);
  const registryDirtyRef = useRef(false);

  const syncVisibleZonesStore = useCallback(() => {
    const nextVisible: string[] = [];
    for (const entry of zonesRef.current.values()) {
      if (entry.hysteresis.visible) {
        nextVisible.push(entry.zoneId);
      }
    }

    const prev = lastVisibleZonesRef.current;
    const isSameList =
      prev.length === nextVisible.length &&
      prev.every((zoneId, idx) => zoneId === nextVisible[idx]);

    if (!isSameList) {
      lastVisibleZonesRef.current = nextVisible;
      useMuseumStore.getState().setVisibleZones(nextVisible);
    }
  }, []);

  const prewarmForcedZones = useCallback(
    (
      navigationMode: NavigationMode,
      activeRoomId: string | null,
      targetRoomId: string | null
    ) => {
      if (zonesRef.current.size === 0) return;

      const nowMs = performance.now();
      let anyChanged = false;

      for (const entry of zonesRef.current.values()) {
        if (
          !isZoneForcedVisible(
            entry.zoneId,
            navigationMode,
            activeRoomId,
            targetRoomId
          )
        ) {
          continue;
        }

        const changed = stepZoneHysteresis(
          entry.hysteresis,
          true,
          nowMs,
          HIDE_DELAY_MS
        );

        if (entry.groupRef.current) {
          entry.groupRef.current.visible = true;
        }

        if (changed) {
          entry.onVisibilityChange(true);
          anyChanged = true;
        }
      }

      if (anyChanged || registryDirtyRef.current) {
        syncVisibleZonesStore();
        registryDirtyRef.current = false;
      }
    },
    [syncVisibleZonesStore]
  );

  const registerZone = useCallback(
    (config: RegisteredZoneConfig) => {
      const existing = zonesRef.current.get(config.zoneId);
      const { navigationMode, activeRoomId, targetRoomId } =
        useMuseumStore.getState();
      const forcedVisible = isZoneForcedVisible(
        config.zoneId,
        navigationMode,
        activeRoomId,
        targetRoomId
      );
      const initialHysteresis =
        existing?.hysteresis ??
        createZoneHysteresisState(config.initialVisible || forcedVisible);

      if (forcedVisible && !initialHysteresis.visible) {
        stepZoneHysteresis(
          initialHysteresis,
          true,
          performance.now(),
          HIDE_DELAY_MS
        );
      }

      zonesRef.current.set(config.zoneId, {
        ...config,
        hysteresis: initialHysteresis,
      });

      if (config.groupRef.current) {
        config.groupRef.current.visible = initialHysteresis.visible;
      }
      if (initialHysteresis.visible !== config.initialVisible) {
        config.onVisibilityChange(initialHysteresis.visible);
      }

      registryDirtyRef.current = true;
    },
    []
  );

  const unregisterZone = useCallback((zoneId: string) => {
    if (zonesRef.current.delete(zoneId)) {
      registryDirtyRef.current = true;
    }
  }, []);

  useEffect(() => {
    const initial = useMuseumStore.getState();
    prewarmForcedZones(
      initial.navigationMode,
      initial.activeRoomId,
      initial.targetRoomId
    );

    const unsubscribe = useMuseumStore.subscribe((state, prev) => {
      if (
        state.targetRoomId !== prev.targetRoomId ||
        state.activeRoomId !== prev.activeRoomId ||
        state.navigationMode !== prev.navigationMode
      ) {
        prewarmForcedZones(
          state.navigationMode,
          state.activeRoomId,
          state.targetRoomId
        );
      }
    });

    return () => {
      unsubscribe();
    };
  }, [prewarmForcedZones]);

  const registryValue = useMemo(
    () => ({ registerZone, unregisterZone }),
    [registerZone, unregisterZone]
  );

  useFrame(({ camera }) => {
    if (zonesRef.current.size === 0) {
      return;
    }

    camera.updateMatrixWorld();
    updateCameraFrustum(
      camera,
      frustumRef.current,
      projScreenMatrixRef.current
    );

    const { navigationMode, activeRoomId, targetRoomId } =
      useMuseumStore.getState();
    const nowMs = performance.now();

    let anyChanged = false;

    for (const entry of zonesRef.current.values()) {
      const inPov = evaluateZoneVisibility({
        camera,
        frustum: frustumRef.current,
        zoneBounds: entry.boundsRef.current,
        zoneId: entry.zoneId,
        navMode: navigationMode,
        activeRoomId,
        targetRoomId,
      });

      const changed = stepZoneHysteresis(
        entry.hysteresis,
        inPov,
        nowMs,
        HIDE_DELAY_MS
      );

      if (entry.groupRef.current) {
        entry.groupRef.current.visible = entry.hysteresis.visible;
      }

      if (changed) {
        entry.onVisibilityChange(entry.hysteresis.visible);
        anyChanged = true;
      }
    }

    if (anyChanged || registryDirtyRef.current) {
      syncVisibleZonesStore();
      registryDirtyRef.current = false;
    }
  });

  return (
    <VisibilityRegistryContext.Provider value={registryValue}>
      {children}
    </VisibilityRegistryContext.Provider>
  );
}

export interface VisibilityZoneProps {
  zoneId: string;
  bounds: AABB;
  initialVisible?: boolean;
  children: ReactNode;
}

export function VisibilityZone({
  zoneId,
  bounds,
  initialVisible = false,
  children,
}: VisibilityZoneProps) {
  const registry = useContext(VisibilityRegistryContext);
  const groupRef = useRef<THREE.Group | null>(null);
  const boundsRef = useRef<AABB>(bounds);

  const [zoneState, setZoneState] = useState<ZoneVisibilityContextValue>(() => ({
    isActive: initialVisible,
    hasBeenActive: initialVisible,
  }));

  useEffect(() => {
    boundsRef.current = bounds;
  }, [bounds]);

  useEffect(() => {
    if (!registry) return;

    registry.registerZone({
      zoneId,
      boundsRef,
      groupRef,
      initialVisible,
      onVisibilityChange: (nextVisible: boolean) => {
        setZoneState((prev) => {
          const nextHasBeenActive = prev.hasBeenActive || nextVisible;
          if (
            prev.isActive === nextVisible &&
            prev.hasBeenActive === nextHasBeenActive
          ) {
            return prev;
          }
          return {
            isActive: nextVisible,
            hasBeenActive: nextHasBeenActive,
          };
        });
      },
    });

    return () => {
      registry.unregisterZone(zoneId);
    };
  }, [registry, zoneId, initialVisible]);

  return (
    <ZoneVisibilityContext.Provider value={zoneState}>
      <group
        ref={groupRef}
        name={`visibility-zone-${zoneId}`}
        visible={zoneState.isActive}
      >
        {children}
      </group>
    </ZoneVisibilityContext.Provider>
  );
}
