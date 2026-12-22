'use client';

import { useState, type FormEvent } from 'react';
import type { RoomConfig } from '@/data/rooms.config';
import { useMuseumStore } from '@/store/useMuseumStore';

interface RoomFormState {
  code: string;
  title: string;
  locationTag: string;
  dateRange: string;
  floor: string;
}

const EMPTY_FORM: RoomFormState = {
  code: '',
  title: '',
  locationTag: '',
  dateRange: '',
  floor: '1',
};

const INPUT_CLASS =
  'mt-1.5 min-h-[44px] w-full border border-[#F4F2EE]/18 bg-[#191715] px-3 py-2 font-sans text-sm text-[#F4F2EE] placeholder:text-[#F4F2EE]/30 transition-colors duration-150 focus-visible:border-[#A68A64] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]/40 disabled:opacity-50';

const LABEL_CLASS =
  'block font-mono text-[10px] uppercase tracking-[0.2em] text-[#F4F2EE]/70';

export function CuratorRoomsTab() {
  const rooms = useMuseumStore((state) => state.rooms);
  const dataSource = useMuseumStore((state) => state.dataSource);
  const hydrateMuseumData = useMuseumStore((state) => state.hydrateMuseumData);

  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [form, setForm] = useState<RoomFormState>(EMPTY_FORM);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function startEdit(room: RoomConfig) {
    setEditingRoomId(room.id);
    setConfirmDeleteId(null);
    setErrorMessage(null);
    setForm({
      code: room.code,
      title: room.title,
      locationTag: room.locationTag,
      dateRange: room.dateRange,
      floor: String(room.floor ?? 1),
    });
  }

  function resetForm() {
    setEditingRoomId(null);
    setForm(EMPTY_FORM);
    setErrorMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    const code = form.code.trim();
    const title = form.title.trim();
    const locationTag = form.locationTag.trim();
    const dateRange = form.dateRange.trim();
    const floorNumber = Number.parseInt(form.floor, 10);

    if (!code || !title || !locationTag) {
      setErrorMessage('Code, title, and location tag are required.');
      return;
    }

    if (!Number.isInteger(floorNumber) || floorNumber < 1 || floorNumber > 20) {
      setErrorMessage('Floor must be a whole number between 1 and 20.');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const endpoint = editingRoomId
        ? `/api/rooms/${editingRoomId}`
        : '/api/rooms';
      const method = editingRoomId ? 'PATCH' : 'POST';

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          title,
          locationTag,
          dateRange,
          floor: floorNumber,
          ...(editingRoomId ? {} : { sortOrder: rooms.length }),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setErrorMessage(payload?.error ?? 'Failed to save room.');
        setIsSaving(false);
        return;
      }

      await hydrateMuseumData();
      resetForm();
    } catch {
      setErrorMessage('Network error while saving room. Please retry.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(roomId: string) {
    if (deletingId) return;

    setDeletingId(roomId);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/rooms/${roomId}`, {
        method: 'DELETE',
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setErrorMessage(payload?.error ?? 'Failed to delete room.');
        return;
      }

      if (editingRoomId === roomId) {
        resetForm();
      }
      setConfirmDeleteId(null);
      await hydrateMuseumData();
    } catch {
      setErrorMessage('Network error while deleting room.');
    } finally {
      setDeletingId(null);
    }
  }

  const isFixture = dataSource === 'e2e-fixture';

  return (
    <div className="space-y-8">
      {isFixture ? (
        <p className="border-l-2 border-[#A68A64] bg-[#1A1816] px-3 py-2 font-sans text-xs leading-relaxed text-[#F4F2EE]/75">
          Previewing E2E fixture wings. Saving a new room initializes your live
          exhibition archive.
        </p>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="flex items-center justify-between">
          <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A68A64]">
            {editingRoomId ? 'EDIT WING' : 'ADD NEW WING'}
          </h3>
          {editingRoomId ? (
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[44px] px-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F4F2EE]/65 transition-colors hover:text-[#A68A64]"
            >
              CANCEL EDIT
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="room-code" className={LABEL_CLASS}>
              CODE
            </label>
            <input
              id="room-code"
              type="text"
              required
              disabled={isSaving}
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder="WING 01"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="room-floor" className={LABEL_CLASS}>
              FLOOR
            </label>
            <input
              id="room-floor"
              type="number"
              min={1}
              max={20}
              required
              disabled={isSaving}
              value={form.floor}
              onChange={(e) => setForm({ ...form, floor: e.target.value })}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="room-title" className={LABEL_CLASS}>
            TITLE
          </label>
          <input
            id="room-title"
            type="text"
            required
            disabled={isSaving}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="KYOTO AUTUMN"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="room-location" className={LABEL_CLASS}>
            LOCATION TAG
          </label>
          <input
            id="room-location"
            type="text"
            required
            disabled={isSaving}
            value={form.locationTag}
            onChange={(e) => setForm({ ...form, locationTag: e.target.value })}
            placeholder="FLOOR 01 — KYOTO, JAPAN"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="room-dates" className={LABEL_CLASS}>
            DATE RANGE
          </label>
          <input
            id="room-dates"
            type="text"
            disabled={isSaving}
            value={form.dateRange}
            onChange={(e) => setForm({ ...form, dateRange: e.target.value })}
            placeholder="NOVEMBER 2026"
            className={INPUT_CLASS}
          />
        </div>

        {errorMessage ? (
          <p
            role="alert"
            className="border-l-2 border-[#A68A64] bg-[#1D1A17] px-3 py-2 font-sans text-xs leading-relaxed text-[#F4F2EE]/90"
          >
            {errorMessage}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={isSaving}
          className="min-h-[44px] w-full border border-[#A68A64] bg-[#A68A64] px-4 py-2.5 font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#11100F] transition-all duration-150 hover:bg-[#b59973] active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
        >
          {isSaving
            ? 'SAVING...'
            : editingRoomId
              ? 'SAVE ROOM CHANGES'
              : 'CREATE ROOM'}
        </button>
      </form>

      <div className="border-t border-[#A68A64]/20 pt-6">
        <div className="flex items-center justify-between">
          <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A68A64]">
            GALLERY WINGS
          </h3>
          <span className="font-mono text-[10px] text-[#F4F2EE]/55 tabular-nums">
            {String(rooms.length).padStart(2, '0')} TOTAL
          </span>
        </div>

        {rooms.length === 0 ? (
          <p className="mt-4 border border-[#F4F2EE]/12 p-4 font-sans text-xs leading-relaxed text-[#F4F2EE]/60">
            No gallery wings recorded yet. Create the first wing above.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {rooms.map((room) => {
              const isConfirming = confirmDeleteId === room.id;
              const isDeleting = deletingId === room.id;
              const disabledRow = isFixture || isDeleting;

              return (
                <li
                  key={room.id}
                  className="border border-[#F4F2EE]/14 bg-[#181614] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#A68A64] tabular-nums">
                        {room.code} · FL {String(room.floor ?? 1).padStart(2, '0')}
                      </p>
                      <p className="mt-1 truncate font-serif text-lg tracking-tight text-[#F4F2EE]">
                        {room.title}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-[0.12em] text-[#F4F2EE]/55 tabular-nums">
                        {room.exhibits.length} SLOTS
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#F4F2EE]/10 pt-2.5">
                    <button
                      type="button"
                      disabled={disabledRow}
                      onClick={() => startEdit(room)}
                      className="min-h-[44px] border border-[#F4F2EE]/20 px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#F4F2EE]/85 transition-all duration-150 hover:border-[#A68A64] hover:text-[#A68A64] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      EDIT
                    </button>

                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={disabledRow}
                          onClick={() => void handleDelete(room.id)}
                          className="min-h-[44px] border border-[#A68A64] bg-[#A68A64] px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#11100F] transition-all duration-150 hover:bg-[#b59973] active:scale-[0.98] disabled:opacity-50"
                        >
                          {isDeleting ? 'DELETING...' : 'CONFIRM DELETE'}
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[44px] px-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#F4F2EE]/60 hover:text-[#F4F2EE]"
                        >
                          CANCEL
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={disabledRow}
                        onClick={() => setConfirmDeleteId(room.id)}
                        className="min-h-[44px] border border-[#F4F2EE]/15 px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#F4F2EE]/65 transition-all duration-150 hover:border-[#A68A64]/70 hover:text-[#F4F2EE] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        DELETE
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
