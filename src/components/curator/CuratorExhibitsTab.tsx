'use client';

import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  ExhibitAspectRatio,
  ExhibitItem,
  ExhibitMediaType,
} from '@/data/rooms.config';
import { useMuseumStore } from '@/store/useMuseumStore';

interface ExhibitFormState {
  code: string;
  title: string;
  dateLabel: string;
  locationLabel: string;
  aspectRatio: ExhibitAspectRatio;
  caption: string;
  mediaType: ExhibitMediaType;
  src: string;
  posterUrl: string;
  storagePublicId: string;
}

const EMPTY_EXHIBIT_FORM: ExhibitFormState = {
  code: '',
  title: '',
  dateLabel: '',
  locationLabel: '',
  aspectRatio: '4:5',
  caption: '',
  mediaType: 'image',
  src: '',
  posterUrl: '',
  storagePublicId: '',
};

const ASPECT_RATIOS: readonly ExhibitAspectRatio[] = ['4:5', '16:9', '1:1', '9:16'];

const INPUT_CLASS =
  'mt-1.5 min-h-[44px] w-full border border-[#F4F2EE]/18 bg-[#191715] px-3 py-2 font-sans text-sm text-[#F4F2EE] placeholder:text-[#F4F2EE]/30 transition-colors duration-150 focus-visible:border-[#A68A64] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]/40 disabled:opacity-50';

const LABEL_CLASS =
  'block font-mono text-[10px] uppercase tracking-[0.2em] text-[#F4F2EE]/70';

interface UploadResultPayload {
  url?: string;
  posterUrl?: string | null;
  publicId?: string;
  mediaType?: ExhibitMediaType;
  error?: string;
}

function uploadFileWithProgress(
  file: File,
  onProgress: (percent: number) => void
): Promise<UploadResultPayload> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      let body: UploadResultPayload = {};
      try {
        body = JSON.parse(xhr.responseText) as UploadResultPayload;
      } catch {
        body = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(body);
      } else {
        reject(new Error(body.error ?? 'Failed to upload media file.'));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error during media upload.'));
    };

    const formData = new FormData();
    formData.append('file', file);
    xhr.send(formData);
  });
}

export function CuratorExhibitsTab() {
  const rooms = useMuseumStore((state) => state.rooms);
  const dataSource = useMuseumStore((state) => state.dataSource);
  const activeRoomId = useMuseumStore((state) => state.activeRoomId);
  const hydrateMuseumData = useMuseumStore((state) => state.hydrateMuseumData);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedRoomId, setSelectedRoomId] = useState<string>(() => {
    if (activeRoomId && rooms.some((r) => r.id === activeRoomId)) {
      return activeRoomId;
    }
    return rooms[0]?.id ?? '';
  });

  const resolvedRoomId = useMemo(() => {
    if (rooms.some((r) => r.id === selectedRoomId)) return selectedRoomId;
    return rooms[0]?.id ?? '';
  }, [rooms, selectedRoomId]);

  const currentRoom = useMemo(
    () => rooms.find((r) => r.id === resolvedRoomId),
    [rooms, resolvedRoomId]
  );

  const [editingExhibitId, setEditingExhibitId] = useState<string | null>(null);
  const [form, setForm] = useState<ExhibitFormState>(EMPTY_EXHIBIT_FORM);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function resetForm() {
    setEditingExhibitId(null);
    setForm(EMPTY_EXHIBIT_FORM);
    setUploadProgress(null);
    setErrorMessage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function startEdit(exhibit: ExhibitItem) {
    setEditingExhibitId(exhibit.id);
    setConfirmDeleteId(null);
    setErrorMessage(null);
    setUploadProgress(null);
    setForm({
      code: exhibit.code,
      title: exhibit.title,
      dateLabel: exhibit.dateLabel,
      locationLabel: exhibit.locationLabel,
      aspectRatio: exhibit.aspectRatio,
      caption: exhibit.caption,
      mediaType: exhibit.mediaType,
      src: exhibit.src ?? '',
      posterUrl: exhibit.posterUrl ?? '',
      storagePublicId: exhibit.storagePublicId ?? '',
    });
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    setIsUploading(true);
    setUploadProgress(0);

    try {
      const result = await uploadFileWithProgress(file, setUploadProgress);
      if (!result.url || !result.publicId || !result.mediaType) {
        throw new Error('Incomplete upload response.');
      }

      setForm((prev) => ({
        ...prev,
        mediaType: result.mediaType!,
        src: result.url!,
        posterUrl: result.posterUrl ?? '',
        storagePublicId: result.publicId!,
      }));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to upload media.'
      );
      setUploadProgress(null);
    } finally {
      setIsUploading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || isUploading || !resolvedRoomId) return;

    const code = form.code.trim();
    const title = form.title.trim();
    if (!code || !title) {
      setErrorMessage('Exhibit code and title are required.');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    const payload = {
      roomId: resolvedRoomId,
      code,
      title,
      dateLabel: form.dateLabel.trim(),
      locationLabel: form.locationLabel.trim(),
      aspectRatio: form.aspectRatio,
      caption: form.caption.trim(),
      mediaType: form.mediaType,
      src: form.src.trim() ? form.src.trim() : null,
      posterUrl: form.posterUrl.trim() ? form.posterUrl.trim() : null,
      storagePublicId: form.storagePublicId.trim()
        ? form.storagePublicId.trim()
        : null,
      ...(editingExhibitId
        ? {}
        : { sortOrder: currentRoom?.exhibits.length ?? 0 }),
    };

    try {
      const endpoint = editingExhibitId
        ? `/api/exhibits/${editingExhibitId}`
        : '/api/exhibits';
      const method = editingExhibitId ? 'PATCH' : 'POST';

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setErrorMessage(body?.error ?? 'Failed to save exhibit.');
        setIsSaving(false);
        return;
      }

      await hydrateMuseumData();
      resetForm();
    } catch {
      setErrorMessage('Network error while saving exhibit.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(exhibitId: string) {
    if (deletingId) return;
    setDeletingId(exhibitId);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/exhibits/${exhibitId}`, {
        method: 'DELETE',
      });
      const body = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setErrorMessage(body?.error ?? 'Failed to delete exhibit.');
        return;
      }

      if (editingExhibitId === exhibitId) {
        resetForm();
      }
      setConfirmDeleteId(null);
      await hydrateMuseumData();
    } catch {
      setErrorMessage('Network error while deleting exhibit.');
    } finally {
      setDeletingId(null);
    }
  }

  if (rooms.length === 0) {
    return (
      <p className="border border-[#F4F2EE]/14 p-4 font-sans text-xs leading-relaxed text-[#F4F2EE]/70">
        Create a gallery wing in the Rooms tab before uploading exhibits.
      </p>
    );
  }

  const isFixture = dataSource === 'e2e-fixture';
  const exhibits = currentRoom?.exhibits ?? [];

  return (
    <div className="space-y-8">
      <div>
        <label htmlFor="exhibit-room-select" className={LABEL_CLASS}>
          TARGET GALLERY WING
        </label>
        <select
          id="exhibit-room-select"
          value={resolvedRoomId}
          onChange={(e) => {
            setSelectedRoomId(e.target.value);
            resetForm();
          }}
          className={INPUT_CLASS}
        >
          {rooms.map((room) => (
            <option key={room.id} value={room.id}>
              {room.code} — {room.title}
            </option>
          ))}
        </select>
      </div>

      {isFixture ? (
        <p className="border-l-2 border-[#A68A64] bg-[#1A1816] px-3 py-2 font-sans text-xs leading-relaxed text-[#F4F2EE]/75">
          E2E fixture wings are active. Create a database room in the Rooms tab
          first to persist new exhibits.
        </p>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="flex items-center justify-between">
          <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A68A64]">
            {editingExhibitId ? 'EDIT EXHIBIT' : 'ADD EXHIBIT'}
          </h3>
          {editingExhibitId ? (
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[44px] px-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F4F2EE]/65 hover:text-[#A68A64]"
            >
              CANCEL EDIT
            </button>
          ) : null}
        </div>

        <div>
          <label htmlFor="exhibit-file" className={LABEL_CLASS}>
            MEDIA FILE (JPG, PNG, WEBP, MP4, WEBM)
          </label>
          <input
            ref={fileInputRef}
            id="exhibit-file"
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            disabled={isUploading || isSaving || isFixture}
            onChange={(e) => void handleFileChange(e)}
            className="mt-1.5 block min-h-[44px] w-full cursor-pointer border border-[#F4F2EE]/18 bg-[#191715] px-3 py-2.5 font-mono text-[11px] text-[#F4F2EE]/80 file:mr-3 file:border-0 file:bg-[#A68A64]/20 file:px-2.5 file:py-1 file:font-mono file:text-[10px] file:uppercase file:tracking-[0.14em] file:text-[#A68A64] disabled:cursor-not-allowed disabled:opacity-50"
          />

          {isUploading && uploadProgress !== null ? (
            <div className="mt-2 space-y-1">
              <div className="flex justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#A68A64] tabular-nums">
                <span>UPLOADING MEDIA</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-1 w-full bg-[#F4F2EE]/12">
                <div
                  className="h-1 bg-[#A68A64] transition-[width] duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          ) : null}

          {form.src ? (
            <div className="mt-3 overflow-hidden border border-[#A68A64]/35 bg-[#0E0D0C]">
              {form.mediaType === 'video' ? (
                <video
                  src={form.src}
                  poster={form.posterUrl || undefined}
                  muted
                  playsInline
                  controls
                  className="max-h-36 w-full object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={form.src}
                  alt={form.title || 'Uploaded exhibit preview'}
                  className="max-h-36 w-full object-contain"
                />
              )}
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="exhibit-code" className={LABEL_CLASS}>
              CODE
            </label>
            <input
              id="exhibit-code"
              type="text"
              required
              disabled={isSaving || isFixture}
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder="W1-01"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="exhibit-aspect" className={LABEL_CLASS}>
              ASPECT RATIO
            </label>
            <select
              id="exhibit-aspect"
              disabled={isSaving || isFixture}
              value={form.aspectRatio}
              onChange={(e) =>
                setForm({
                  ...form,
                  aspectRatio: e.target.value as ExhibitAspectRatio,
                })
              }
              className={INPUT_CLASS}
            >
              {ASPECT_RATIOS.map((ratio) => (
                <option key={ratio} value={ratio}>
                  {ratio}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="exhibit-title" className={LABEL_CLASS}>
            TITLE
          </label>
          <input
            id="exhibit-title"
            type="text"
            required
            disabled={isSaving || isFixture}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="MORNING IN ARASHIYAMA"
            className={INPUT_CLASS}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="exhibit-date" className={LABEL_CLASS}>
              DATE LABEL
            </label>
            <input
              id="exhibit-date"
              type="text"
              disabled={isSaving || isFixture}
              value={form.dateLabel}
              onChange={(e) => setForm({ ...form, dateLabel: e.target.value })}
              placeholder="14 NOV 2026"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="exhibit-location" className={LABEL_CLASS}>
              LOCATION
            </label>
            <input
              id="exhibit-location"
              type="text"
              disabled={isSaving || isFixture}
              value={form.locationLabel}
              onChange={(e) =>
                setForm({ ...form, locationLabel: e.target.value })
              }
              placeholder="KYOTO, JAPAN"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label htmlFor="exhibit-caption" className={LABEL_CLASS}>
            CURATORIAL CAPTION
          </label>
          <textarea
            id="exhibit-caption"
            rows={3}
            disabled={isSaving || isFixture}
            value={form.caption}
            onChange={(e) => setForm({ ...form, caption: e.target.value })}
            placeholder="Short curatorial memory note..."
            className="mt-1.5 w-full border border-[#F4F2EE]/18 bg-[#191715] px-3 py-2 font-sans text-sm leading-relaxed text-[#F4F2EE] placeholder:text-[#F4F2EE]/30 focus-visible:border-[#A68A64] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]/40 disabled:opacity-50"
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
          disabled={isSaving || isUploading || isFixture}
          className="min-h-[44px] w-full border border-[#A68A64] bg-[#A68A64] px-4 py-2.5 font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#11100F] transition-all duration-150 hover:bg-[#b59973] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
        >
          {isSaving
            ? 'SAVING...'
            : editingExhibitId
              ? 'SAVE EXHIBIT CHANGES'
              : 'SAVE EXHIBIT'}
        </button>
      </form>

      <div className="border-t border-[#A68A64]/20 pt-6">
        <div className="flex items-center justify-between">
          <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A68A64]">
            WING EXHIBITS
          </h3>
          <span className="font-mono text-[10px] text-[#F4F2EE]/55 tabular-nums">
            {String(exhibits.length).padStart(2, '0')} ITEMS
          </span>
        </div>

        {exhibits.length === 0 ? (
          <p className="mt-4 border border-[#F4F2EE]/12 p-4 font-sans text-xs leading-relaxed text-[#F4F2EE]/60">
            This wing has no exhibits yet. Upload a photo or video above to add
            one.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {exhibits.map((exhibit) => {
              const isConfirming = confirmDeleteId === exhibit.id;
              const isDeleting = deletingId === exhibit.id;
              const disabledRow = isFixture || isDeleting;

              return (
                <li
                  key={exhibit.id}
                  className="border border-[#F4F2EE]/14 bg-[#181614] p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#A68A64] tabular-nums">
                        {exhibit.code} · {exhibit.mediaType.toUpperCase()} ·{' '}
                        {exhibit.aspectRatio}
                      </p>
                      <p className="mt-1 truncate font-serif text-lg tracking-tight text-[#F4F2EE]">
                        {exhibit.title}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#F4F2EE]/10 pt-2.5">
                    <button
                      type="button"
                      disabled={disabledRow}
                      onClick={() => startEdit(exhibit)}
                      className="min-h-[44px] border border-[#F4F2EE]/20 px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#F4F2EE]/85 transition-all duration-150 hover:border-[#A68A64] hover:text-[#A68A64] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      EDIT
                    </button>

                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={disabledRow}
                          onClick={() => void handleDelete(exhibit.id)}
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
                        onClick={() => setConfirmDeleteId(exhibit.id)}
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
