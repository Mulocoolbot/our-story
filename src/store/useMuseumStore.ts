import { create } from 'zustand';
import { type RoomConfig } from '@/data/rooms.config';
import type {
  WishlistCategory,
  WishlistItem,
  WishlistStatus,
} from '@/data/wishlist.config';
import {
  EMPTY_MUSEUM_LAYOUT,
  type MuseumLayout,
  computeMuseumLayout,
  getComputedExhibitById,
  getComputedRoomById,
  getNearestExhibitInRoom,
} from '@/lib/roomLayout';

export type NavigationMode = 'exterior' | 'hub' | 'transitioning' | 'room';
export type MuseumDataSource = 'database' | 'e2e-fixture' | 'empty';

export interface CuratorProfile {
  id: string;
  email: string;
  displayName: string;
}

export interface CreateWishlistItemInput {
  title: string;
  location?: string;
  category?: WishlistCategory;
  targetNote?: string;
}

export interface UpdateWishlistItemInput {
  title?: string;
  location?: string;
  category?: WishlistCategory;
  targetNote?: string;
  status?: WishlistStatus;
}

export interface WishlistMutationResult {
  ok: boolean;
  item?: WishlistItem;
  error?: string;
}

const HUB_ARRIVAL_THRESHOLD = 0.92;

export interface MuseumState {
  rooms: RoomConfig[];
  layout: MuseumLayout;
  dataSource: MuseumDataSource;
  isMuseumDataLoaded: boolean;
  curator: CuratorProfile | null;
  isSidebarOpen: boolean;
  isWishlistBookOpen: boolean;
  wishlistItems: WishlistItem[];
  wishlistLoading: boolean;
  wishlistError: string | null;

  navigationMode: NavigationMode;
  activeRoomId: string | null;
  targetRoomId: string | null;
  exteriorProgress: number;
  roomScrollProgress: number;
  hasInteractedAudio: boolean;
  inspectedExhibitId: string | null;
  nearestExhibitId: string | null;
  nearestExhibitIndex: number | null;
  isExhibitAligned: boolean;
  cameraZoneId: string;
  cameraWasClamped: boolean;
  visibleZones: string[];
  isMuted: boolean;
  audioReady: boolean;
  iosFullscreenRequested: boolean;

  // Legacy Sprint 1 fields retained until HUD & Canvas integration steps complete
  hasEntered: boolean;
  scrollProgress: number;

  setCurator: (curator: CuratorProfile | null) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  hydrateMuseumData: () => Promise<void>;
  hydrateCuratorSession: () => Promise<void>;
  openWishlistBook: () => void;
  closeWishlistBook: () => void;
  fetchWishlist: () => Promise<void>;
  createWishlistItem: (
    input: CreateWishlistItemInput
  ) => Promise<WishlistMutationResult>;
  updateWishlistItem: (
    id: string,
    input: UpdateWishlistItemInput
  ) => Promise<WishlistMutationResult>;
  toggleWishlistStatus: (
    id: string,
    nextStatus: WishlistStatus
  ) => Promise<WishlistMutationResult>;
  deleteWishlistItem: (
    id: string
  ) => Promise<{ ok: boolean; error?: string }>;

  setNavigationMode: (mode: NavigationMode) => void;
  setExteriorProgress: (progress: number) => void;
  setRoomScrollProgress: (progress: number) => void;
  enterRoom: (roomId: string) => void;
  arriveInRoom: (roomId: string) => void;
  returnToHub: () => void;
  finishReturnToHub: () => void;
  setHasInteractedAudio: (interacted: boolean) => void;
  setNearestExhibit: (exhibitId: string | null, index: number | null) => void;
  setExhibitAligned: (aligned: boolean) => void;
  setCameraTelemetry: (zoneId: string, wasClamped: boolean) => void;
  setVisibleZones: (zones: string[]) => void;
  setInspectedExhibitId: (exhibitId: string | null) => void;
  toggleMute: () => void;
  setMuted: (muted: boolean) => void;
  setAudioReady: (ready: boolean) => void;
  setIosFullscreenRequested: (requested: boolean) => void;
  toggleIosFullscreenRequested: () => void;
  enterMuseum: () => void;
  setActiveRoomId: (roomId: string | null) => void;
  setScrollProgress: (progress: number) => void;
}

interface MuseumApiResponse {
  source?: unknown;
  rooms?: unknown;
}

interface AuthMeApiResponse {
  authenticated?: unknown;
  curator?: unknown;
}

interface WishlistListApiResponse {
  items?: unknown;
  error?: unknown;
}

interface WishlistItemApiResponse {
  item?: unknown;
  error?: unknown;
}

async function extractApiErrorMessage(
  response: Response,
  fallback: string
): Promise<string> {
  try {
    const data = (await response.json()) as { error?: unknown };
    if (typeof data.error === 'string' && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // Ignore non-JSON error payloads.
  }
  return fallback;
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function isValidCuratorProfile(value: unknown): value is CuratorProfile {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    record.id.length > 0 &&
    typeof record.email === 'string' &&
    record.email.length > 0 &&
    typeof record.displayName === 'string' &&
    record.displayName.length > 0
  );
}

function computeExteriorProgressPatch(
  state: MuseumState,
  progress: number
): Partial<MuseumState> | MuseumState {
  const clamped = clampUnit(progress);

  if (state.navigationMode === 'exterior' || state.navigationMode === 'hub') {
    const nextMode: NavigationMode =
      clamped >= HUB_ARRIVAL_THRESHOLD ? 'hub' : 'exterior';

    if (
      state.exteriorProgress === clamped &&
      state.scrollProgress === clamped &&
      state.navigationMode === nextMode &&
      state.nearestExhibitId === null &&
      state.nearestExhibitIndex === null
    ) {
      return state;
    }

    return {
      exteriorProgress: clamped,
      scrollProgress: clamped,
      navigationMode: nextMode,
      nearestExhibitId: null,
      nearestExhibitIndex: null,
    };
  }

  return state.exteriorProgress === clamped
    ? state
    : { exteriorProgress: clamped };
}

function computeRoomScrollPatch(
  state: MuseumState,
  progress: number
): Partial<MuseumState> | MuseumState {
  const clamped = clampUnit(progress);
  const nearest = getNearestExhibitInRoom(
    state.activeRoomId,
    clamped,
    state.layout
  );

  if (
    state.roomScrollProgress === clamped &&
    state.scrollProgress === clamped &&
    state.nearestExhibitId === nearest.exhibitId &&
    state.nearestExhibitIndex === nearest.exhibitIndex
  ) {
    return state;
  }

  return {
    roomScrollProgress: clamped,
    scrollProgress: clamped,
    nearestExhibitId: nearest.exhibitId,
    nearestExhibitIndex: nearest.exhibitIndex,
  };
}

export const useMuseumStore = create<MuseumState>((set, get) => ({
  rooms: [],
  layout: EMPTY_MUSEUM_LAYOUT,
  dataSource: 'empty',
  isMuseumDataLoaded: false,
  curator: null,
  isSidebarOpen: false,
  isWishlistBookOpen: false,
  wishlistItems: [],
  wishlistLoading: false,
  wishlistError: null,

  navigationMode: 'exterior',
  activeRoomId: null,
  targetRoomId: null,
  exteriorProgress: 0,
  roomScrollProgress: 0,
  hasInteractedAudio: false,
  inspectedExhibitId: null,
  nearestExhibitId: null,
  nearestExhibitIndex: null,
  isExhibitAligned: false,
  cameraZoneId: 'exterior',
  cameraWasClamped: false,
  visibleZones: ['exterior', 'hub'],
  isMuted: false,
  audioReady: false,
  iosFullscreenRequested: false,
  hasEntered: false,
  scrollProgress: 0,

  setCurator: (curator: CuratorProfile | null) =>
    set((state) => ({
      curator,
      isSidebarOpen: curator ? state.isSidebarOpen : false,
      isWishlistBookOpen: curator ? state.isWishlistBookOpen : false,
      wishlistItems: curator ? state.wishlistItems : [],
      wishlistLoading: curator ? state.wishlistLoading : false,
      wishlistError: curator ? state.wishlistError : null,
    })),

  setSidebarOpen: (open: boolean) =>
    set((state) => ({
      isSidebarOpen: state.curator ? open : false,
    })),

  toggleSidebar: () =>
    set((state) => ({
      isSidebarOpen: state.curator ? !state.isSidebarOpen : false,
    })),

  hydrateMuseumData: async () => {
    try {
      const response = await fetch('/api/museum', { cache: 'no-store' });
      if (!response.ok) {
        set({ isMuseumDataLoaded: true });
        return;
      }

      const data = (await response.json()) as MuseumApiResponse;
      if (
        (data.source !== 'database' &&
          data.source !== 'e2e-fixture' &&
          data.source !== 'empty') ||
        !Array.isArray(data.rooms)
      ) {
        set({ isMuseumDataLoaded: true });
        return;
      }

      const nextRooms = data.rooms as RoomConfig[];
      const nextLayout = computeMuseumLayout(nextRooms);

      set((state) => {
        const activeRoomValid =
          !state.activeRoomId ||
          Boolean(getComputedRoomById(state.activeRoomId, nextLayout));
        const targetRoomValid =
          !state.targetRoomId ||
          Boolean(getComputedRoomById(state.targetRoomId, nextLayout));
        const inspectedValid =
          !state.inspectedExhibitId ||
          Boolean(getComputedExhibitById(state.inspectedExhibitId, nextLayout));

        const patch: Partial<MuseumState> = {
          rooms: nextRooms,
          layout: nextLayout,
          dataSource: data.source as MuseumDataSource,
          isMuseumDataLoaded: true,
        };

        if (!inspectedValid) {
          patch.inspectedExhibitId = null;
        }

        if (!activeRoomValid || !targetRoomValid) {
          patch.navigationMode = 'hub';
          patch.activeRoomId = null;
          patch.targetRoomId = null;
          patch.exteriorProgress = 1;
          patch.roomScrollProgress = 0;
          patch.scrollProgress = 1;
          patch.nearestExhibitId = null;
          patch.nearestExhibitIndex = null;
          patch.isExhibitAligned = false;
        } else if (state.navigationMode === 'room' && state.activeRoomId) {
          const nearest = getNearestExhibitInRoom(
            state.activeRoomId,
            state.roomScrollProgress,
            nextLayout
          );
          patch.nearestExhibitId = nearest.exhibitId;
          patch.nearestExhibitIndex = nearest.exhibitIndex;
        }

        return patch;
      });
    } catch {
      set({ isMuseumDataLoaded: true });
    }
  },

  hydrateCuratorSession: async () => {
    try {
      const response = await fetch('/api/auth/me', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!response.ok) return;

      const data = (await response.json()) as AuthMeApiResponse;
      if (data.authenticated === true && isValidCuratorProfile(data.curator)) {
        set({ curator: data.curator });
      } else {
        set({
          curator: null,
          isSidebarOpen: false,
          isWishlistBookOpen: false,
          wishlistItems: [],
          wishlistLoading: false,
          wishlistError: null,
        });
      }
    } catch {
      // Keep public unauthenticated state if session check fails.
    }
  },

  openWishlistBook: () => {
    if (!get().curator) return;
    set({
      isWishlistBookOpen: true,
      isSidebarOpen: false,
    });
    void get().fetchWishlist();
  },

  closeWishlistBook: () => set({ isWishlistBookOpen: false }),

  fetchWishlist: async () => {
    if (!get().curator) {
      set({
        isWishlistBookOpen: false,
        wishlistItems: [],
        wishlistLoading: false,
        wishlistError: null,
      });
      return;
    }

    set({ wishlistLoading: true, wishlistError: null });
    try {
      const response = await fetch('/api/wishlist', {
        cache: 'no-store',
        credentials: 'same-origin',
      });

      if (response.status === 401) {
        set({
          curator: null,
          isSidebarOpen: false,
          isWishlistBookOpen: false,
          wishlistItems: [],
          wishlistLoading: false,
          wishlistError: null,
        });
        return;
      }

      if (!response.ok) {
        const message = await extractApiErrorMessage(
          response,
          'Unable to load private wishlist ledger.'
        );
        set({ wishlistLoading: false, wishlistError: message });
        return;
      }

      const data = (await response.json()) as WishlistListApiResponse;
      const items = Array.isArray(data.items)
        ? (data.items as WishlistItem[])
        : [];
      set({
        wishlistItems: items,
        wishlistLoading: false,
        wishlistError: null,
      });
    } catch {
      set({
        wishlistLoading: false,
        wishlistError: 'Network error while loading wishlist ledger.',
      });
    }
  },

  createWishlistItem: async (input: CreateWishlistItemInput) => {
    if (!get().curator) {
      return { ok: false, error: 'Curator authentication is required.' };
    }

    try {
      const response = await fetch('/api/wishlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(input),
      });

      if (response.status === 401) {
        set({
          curator: null,
          isSidebarOpen: false,
          isWishlistBookOpen: false,
          wishlistItems: [],
          wishlistLoading: false,
          wishlistError: null,
        });
        return { ok: false, error: 'Curator session expired.' };
      }

      if (!response.ok) {
        const message = await extractApiErrorMessage(
          response,
          'Failed to save wishlist entry.'
        );
        return { ok: false, error: message };
      }

      const data = (await response.json()) as WishlistItemApiResponse;
      const created = data.item as WishlistItem | undefined;
      if (!created) {
        return { ok: false, error: 'Unexpected response from wishlist API.' };
      }

      set((state) => ({
        wishlistItems: [...state.wishlistItems, created],
        wishlistError: null,
      }));
      return { ok: true, item: created };
    } catch {
      return { ok: false, error: 'Network error while saving wishlist entry.' };
    }
  },

  updateWishlistItem: async (id: string, input: UpdateWishlistItemInput) => {
    if (!get().curator) {
      return { ok: false, error: 'Curator authentication is required.' };
    }

    try {
      const response = await fetch(`/api/wishlist/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(input),
      });

      if (response.status === 401) {
        set({
          curator: null,
          isSidebarOpen: false,
          isWishlistBookOpen: false,
          wishlistItems: [],
          wishlistLoading: false,
          wishlistError: null,
        });
        return { ok: false, error: 'Curator session expired.' };
      }

      if (!response.ok) {
        const message = await extractApiErrorMessage(
          response,
          'Failed to update wishlist entry.'
        );
        return { ok: false, error: message };
      }

      const data = (await response.json()) as WishlistItemApiResponse;
      const updated = data.item as WishlistItem | undefined;
      if (!updated) {
        return { ok: false, error: 'Unexpected response from wishlist API.' };
      }

      set((state) => ({
        wishlistItems: state.wishlistItems.map((item) =>
          item.id === id ? updated : item
        ),
        wishlistError: null,
      }));
      return { ok: true, item: updated };
    } catch {
      return {
        ok: false,
        error: 'Network error while updating wishlist entry.',
      };
    }
  },

  toggleWishlistStatus: async (id: string, nextStatus: WishlistStatus) => {
    if (!get().curator) {
      return { ok: false, error: 'Curator authentication is required.' };
    }

    try {
      const response = await fetch(`/api/wishlist/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ status: nextStatus }),
      });

      if (response.status === 401) {
        set({
          curator: null,
          isSidebarOpen: false,
          isWishlistBookOpen: false,
          wishlistItems: [],
          wishlistLoading: false,
          wishlistError: null,
        });
        return { ok: false, error: 'Curator session expired.' };
      }

      if (!response.ok) {
        const message = await extractApiErrorMessage(
          response,
          'Failed to update wishlist entry.'
        );
        return { ok: false, error: message };
      }

      const data = (await response.json()) as WishlistItemApiResponse;
      const updated = data.item as WishlistItem | undefined;
      if (!updated) {
        return { ok: false, error: 'Unexpected response from wishlist API.' };
      }

      set((state) => ({
        wishlistItems: state.wishlistItems.map((item) =>
          item.id === id ? updated : item
        ),
        wishlistError: null,
      }));
      return { ok: true, item: updated };
    } catch {
      return {
        ok: false,
        error: 'Network error while updating wishlist entry.',
      };
    }
  },

  deleteWishlistItem: async (id: string) => {
    if (!get().curator) {
      return { ok: false, error: 'Curator authentication is required.' };
    }

    try {
      const response = await fetch(`/api/wishlist/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });

      if (response.status === 401) {
        set({
          curator: null,
          isSidebarOpen: false,
          isWishlistBookOpen: false,
          wishlistItems: [],
          wishlistLoading: false,
          wishlistError: null,
        });
        return { ok: false, error: 'Curator session expired.' };
      }

      if (!response.ok) {
        const message = await extractApiErrorMessage(
          response,
          'Failed to delete wishlist entry.'
        );
        return { ok: false, error: message };
      }

      set((state) => ({
        wishlistItems: state.wishlistItems.filter((item) => item.id !== id),
        wishlistError: null,
      }));
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Network error while deleting wishlist entry.',
      };
    }
  },

  setNavigationMode: (mode: NavigationMode) => set({ navigationMode: mode }),

  setExteriorProgress: (progress: number) =>
    set((state) => computeExteriorProgressPatch(state, progress)),

  setRoomScrollProgress: (progress: number) =>
    set((state) => computeRoomScrollPatch(state, progress)),

  enterRoom: (roomId: string) => {
    const layout = get().layout;
    if (!getComputedRoomById(roomId, layout)) return;
    set({
      navigationMode: 'transitioning',
      targetRoomId: roomId,
      inspectedExhibitId: null,
      nearestExhibitId: null,
      nearestExhibitIndex: null,
      isExhibitAligned: false,
      roomScrollProgress: 0,
    });
  },

  arriveInRoom: (roomId: string) => {
    const layout = get().layout;
    if (!getComputedRoomById(roomId, layout)) return;
    const nearest = getNearestExhibitInRoom(roomId, 0, layout);
    set({
      navigationMode: 'room',
      activeRoomId: roomId,
      targetRoomId: null,
      roomScrollProgress: 0,
      scrollProgress: 0,
      inspectedExhibitId: null,
      nearestExhibitId: nearest.exhibitId,
      nearestExhibitIndex: nearest.exhibitIndex,
      isExhibitAligned: false,
    });
  },

  returnToHub: () =>
    set({
      navigationMode: 'transitioning',
      targetRoomId: null,
      inspectedExhibitId: null,
      nearestExhibitId: null,
      nearestExhibitIndex: null,
      isExhibitAligned: false,
    }),

  finishReturnToHub: () =>
    set({
      navigationMode: 'hub',
      activeRoomId: null,
      targetRoomId: null,
      exteriorProgress: 1,
      roomScrollProgress: 0,
      scrollProgress: 1,
      inspectedExhibitId: null,
      nearestExhibitId: null,
      nearestExhibitIndex: null,
      isExhibitAligned: false,
    }),

  setHasInteractedAudio: (interacted: boolean) =>
    set({ hasInteractedAudio: interacted }),

  setNearestExhibit: (exhibitId: string | null, index: number | null) =>
    set((state) =>
      state.nearestExhibitId === exhibitId &&
      state.nearestExhibitIndex === index
        ? state
        : { nearestExhibitId: exhibitId, nearestExhibitIndex: index }
    ),

  setExhibitAligned: (aligned: boolean) =>
    set((state) =>
      state.isExhibitAligned === aligned
        ? state
        : { isExhibitAligned: aligned }
    ),

  setCameraTelemetry: (zoneId: string, wasClamped: boolean) =>
    set((state) =>
      state.cameraZoneId === zoneId && state.cameraWasClamped === wasClamped
        ? state
        : { cameraZoneId: zoneId, cameraWasClamped: wasClamped }
    ),

  setVisibleZones: (zones: string[]) =>
    set((state) => {
      if (
        state.visibleZones.length === zones.length &&
        state.visibleZones.every((zoneId, idx) => zoneId === zones[idx])
      ) {
        return state;
      }
      return { visibleZones: zones };
    }),

  setInspectedExhibitId: (exhibitId: string | null) =>
    set({ inspectedExhibitId: exhibitId }),

  toggleMute: () => set((state) => ({ isMuted: !state.isMuted })),

  setMuted: (muted: boolean) => set({ isMuted: muted }),

  setAudioReady: (ready: boolean) =>
    set((state) => ({
      audioReady: ready,
      hasInteractedAudio: state.hasInteractedAudio || ready,
    })),

  setIosFullscreenRequested: (requested: boolean) =>
    set({ iosFullscreenRequested: requested }),

  toggleIosFullscreenRequested: () =>
    set((state) => ({
      iosFullscreenRequested: !state.iosFullscreenRequested,
    })),

  enterMuseum: () => set({ hasEntered: true, hasInteractedAudio: true }),

  setActiveRoomId: (roomId: string | null) => set({ activeRoomId: roomId }),

  setScrollProgress: (progress: number) =>
    set((state) => {
      if (state.navigationMode === 'transitioning') {
        return state;
      }
      if (state.navigationMode === 'room' && state.activeRoomId) {
        return computeRoomScrollPatch(state, progress);
      }
      return computeExteriorProgressPatch(state, progress);
    }),
}));
