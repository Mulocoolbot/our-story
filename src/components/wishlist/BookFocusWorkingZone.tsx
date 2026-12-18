'use client';

import { useRef, useState, type FormEvent } from 'react';
import { Check, X } from 'lucide-react';
import type { WishlistItem } from '@/data/wishlist.config';
import { useVisualViewportDock } from '@/hooks/useVisualViewportDock';
import type {
  CreateWishlistItemInput,
  UpdateWishlistItemInput,
  WishlistMutationResult,
} from '@/store/useMuseumStore';
import type { BookFocusMode } from '@/components/wishlist/Book3DScene';

interface BookFocusWorkingZoneProps {
  focusMode: BookFocusMode | null;
  items: readonly WishlistItem[];
  onDismiss: () => void;
  onCreateItem: (
    input: CreateWishlistItemInput
  ) => Promise<WishlistMutationResult>;
  onUpdateItem: (
    id: string,
    input: UpdateWishlistItemInput
  ) => Promise<WishlistMutationResult>;
  onToggleStatus: (item: WishlistItem) => Promise<void>;
  onDeleteItem: (item: WishlistItem) => Promise<void>;
}

function autoResizeTextarea(el: HTMLTextAreaElement): void {
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

interface CreateWorkingCardProps {
  isCompactViewport: boolean;
  onDismiss: () => void;
  onCreateItem: (
    input: CreateWishlistItemInput
  ) => Promise<WishlistMutationResult>;
}

function CreateWorkingCard({
  isCompactViewport,
  onDismiss,
  onCreateItem,
}: CreateWorkingCardProps) {
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [targetNote, setTargetNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg('Write a wish on the line first.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    const result = await onCreateItem({
      title: trimmedTitle,
      location: location.trim(),
      category: 'place',
      targetNote: targetNote.trim(),
    });

    if (!result.ok) {
      setIsSaving(false);
      setErrorMsg(result.error ?? 'Unable to save wish.');
      return;
    }

    setIsSaving(false);
    onDismiss();
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="flex flex-col gap-1.5 overflow-hidden text-[#231F1D]"
    >
      <input
        type="text"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={120}
        required
        autoFocus
        enterKeyHint="done"
        aria-label="Wish title"
        placeholder="Write a wish..."
        className="w-full border-b border-[#1A1A1A]/20 bg-transparent py-0.5 font-handwriting text-[18px] leading-snug text-[#231F1D] placeholder:text-[#231F1D]/40 focus:border-[#A68A64] focus:outline-none sm:text-xl"
      />

      <input
        type="text"
        value={location}
        onChange={(event) => setLocation(event.target.value)}
        maxLength={120}
        enterKeyHint="done"
        aria-label="Wish location"
        placeholder="Location (optional)..."
        className="w-full border-b border-[#1A1A1A]/15 bg-transparent py-0.5 font-handwriting text-[16px] leading-snug text-[#745634] placeholder:text-[#231F1D]/35 focus:border-[#A68A64] focus:outline-none"
      />

      {!isCompactViewport ? (
        <textarea
          rows={1}
          value={targetNote}
          onChange={(event) => {
            setTargetNote(event.target.value);
            autoResizeTextarea(event.currentTarget);
          }}
          maxLength={400}
          enterKeyHint="done"
          aria-label="Wish note"
          placeholder="Note (optional)..."
          className="w-full resize-none overflow-hidden border-b border-[#1A1A1A]/15 bg-transparent py-0.5 font-handwriting text-[17px] leading-snug text-[#231F1D]/85 placeholder:text-[#231F1D]/35 focus:border-[#A68A64] focus:outline-none"
        />
      ) : null}

      {errorMsg ? (
        <p role="alert" className="font-mono text-[11px] text-[#8B261D]">
          {errorMsg}
        </p>
      ) : null}

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          disabled={isSaving}
          onClick={onDismiss}
          className="inline-flex min-h-[44px] items-center gap-1 border border-[#1A1A1A]/15 px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#231F1D]/70 transition-all duration-150 hover:border-[#1A1A1A]/40 hover:text-[#231F1D] active:scale-[0.98] disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
          <span>Cancel</span>
        </button>
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex min-h-[44px] items-center gap-1 border border-[#A68A64] bg-[#A68A64]/12 px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#231F1D] transition-all duration-150 hover:bg-[#A68A64]/22 active:scale-[0.98] disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
          <span>{isSaving ? 'Saving' : 'Confirm'}</span>
        </button>
      </div>
    </form>
  );
}

interface InspectWorkingCardProps {
  entry: WishlistItem;
  isCompactViewport: boolean;
  onDismiss: () => void;
  onUpdateItem: (
    id: string,
    input: UpdateWishlistItemInput
  ) => Promise<WishlistMutationResult>;
  onToggleStatus: (item: WishlistItem) => Promise<void>;
  onDeleteItem: (item: WishlistItem) => Promise<void>;
}

function InspectWorkingCard({
  entry,
  isCompactViewport,
  onDismiss,
  onUpdateItem,
  onToggleStatus,
  onDeleteItem,
}: InspectWorkingCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(entry.title);
  const [location, setLocation] = useState(entry.location);
  const [targetNote, setTargetNote] = useState(entry.targetNote);
  const [isMutating, setIsMutating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);

  const isUnlocked = entry.status === 'unlocked';

  const handleToggleCheck = async () => {
    if (isMutating) return;
    setIsMutating(true);
    setErrorMsg(null);
    await onToggleStatus(entry);
    setIsMutating(false);
  };

  const handleDelete = async () => {
    if (isMutating) return;
    setIsMutating(true);
    setErrorMsg(null);
    await onDeleteItem(entry);
    setIsMutating(false);
    onDismiss();
  };

  const handleStartEdit = () => {
    setTitle(entry.title);
    setLocation(entry.location);
    setTargetNote(entry.targetNote);
    setErrorMsg(null);
    setIsEditing(true);
    window.requestAnimationFrame(() => {
      if (noteInputRef.current) {
        autoResizeTextarea(noteInputRef.current);
      }
    });
  };

  const handleSaveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isMutating) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg('Wish title cannot be empty.');
      return;
    }

    setIsMutating(true);
    setErrorMsg(null);

    const result = await onUpdateItem(entry.id, {
      title: trimmedTitle,
      location: location.trim(),
      targetNote: targetNote.trim(),
    });

    if (!result.ok) {
      setIsMutating(false);
      setErrorMsg(result.error ?? 'Unable to update wish.');
      return;
    }

    setIsMutating(false);
    setIsEditing(false);
    onDismiss();
  };

  if (isEditing) {
    return (
      <form
        onSubmit={(event) => void handleSaveEdit(event)}
        className="flex flex-col gap-1.5 overflow-hidden text-[#231F1D]"
      >
        <input
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={120}
          required
          autoFocus
          enterKeyHint="done"
          aria-label="Edit wish title"
          className="w-full border-b border-[#1A1A1A]/20 bg-transparent py-0.5 font-handwriting text-[18px] leading-snug text-[#231F1D] focus:border-[#A68A64] focus:outline-none sm:text-xl"
        />

        <input
          type="text"
          value={location}
          onChange={(event) => setLocation(event.target.value)}
          maxLength={120}
          enterKeyHint="done"
          aria-label="Edit wish location"
          placeholder="Location (optional)..."
          className="w-full border-b border-[#1A1A1A]/15 bg-transparent py-0.5 font-handwriting text-[16px] leading-snug text-[#745634] placeholder:text-[#231F1D]/35 focus:border-[#A68A64] focus:outline-none"
        />

        {!isCompactViewport ? (
          <textarea
            ref={noteInputRef}
            rows={1}
            value={targetNote}
            onChange={(event) => {
              setTargetNote(event.target.value);
              autoResizeTextarea(event.currentTarget);
            }}
            maxLength={400}
            enterKeyHint="done"
            aria-label="Edit wish note"
            placeholder="Note (optional)..."
            className="w-full resize-none overflow-hidden border-b border-[#1A1A1A]/15 bg-transparent py-0.5 font-handwriting text-[17px] leading-snug text-[#231F1D]/85 placeholder:text-[#231F1D]/35 focus:border-[#A68A64] focus:outline-none"
          />
        ) : null}

        {errorMsg ? (
          <p role="alert" className="font-mono text-[11px] text-[#8B261D]">
            {errorMsg}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={isMutating}
            onClick={() => {
              setErrorMsg(null);
              setIsEditing(false);
            }}
            className="inline-flex min-h-[44px] items-center gap-1 border border-[#1A1A1A]/15 px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#231F1D]/70 transition-all duration-150 hover:border-[#1A1A1A]/40 hover:text-[#231F1D] active:scale-[0.98] disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            <span>Cancel</span>
          </button>
          <button
            type="submit"
            disabled={isMutating}
            className="inline-flex min-h-[44px] items-center gap-1 border border-[#A68A64] bg-[#A68A64]/12 px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#231F1D] transition-all duration-150 hover:bg-[#A68A64]/22 active:scale-[0.98] disabled:opacity-50"
          >
            <Check
              className="h-3.5 w-3.5"
              strokeWidth={1.7}
              aria-hidden="true"
            />
            <span>{isMutating ? 'Saving' : 'Confirm'}</span>
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex items-start gap-2.5 overflow-hidden text-[#231F1D]">
      <button
        type="button"
        disabled={isMutating}
        onClick={() => void handleToggleCheck()}
        aria-label={
          isUnlocked ? 'Mark wish as upcoming' : 'Mark wish as completed'
        }
        aria-pressed={isUnlocked}
        className={`mt-0.5 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center border transition-all duration-150 active:scale-[0.96] disabled:opacity-50 ${
          isUnlocked
            ? 'border-[#8F724D] bg-[#A68A64]/18 text-[#6F5432]'
            : 'border-[#231F1D]/35 bg-transparent text-transparent hover:border-[#A68A64]'
        }`}
      >
        <Check className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={handleStartEdit}
        aria-label="Edit wish text inline"
        className="min-w-0 flex-1 overflow-hidden py-1 text-left transition-opacity duration-150 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
      >
        <p
          className={`font-handwriting text-[20px] font-semibold leading-snug sm:text-2xl ${
            isUnlocked
              ? 'line-through decoration-[#8F724D] decoration-2 text-[#231F1D]/55'
              : 'text-[#231F1D]'
          }`}
        >
          {entry.title}
        </p>

        {entry.location ? (
          <p
            className={`mt-0.5 font-handwriting text-[16px] leading-snug ${
              isUnlocked
                ? 'line-through decoration-[#8F724D] decoration-1 text-[#745634]/55'
                : 'text-[#745634]'
            }`}
          >
            {entry.location}
          </p>
        ) : null}

        {entry.targetNote ? (
          <p
            className={`mt-0.5 font-handwriting text-[17px] leading-snug ${
              isUnlocked
                ? 'line-through decoration-[#8F724D] decoration-1 text-[#231F1D]/50'
                : 'text-[#231F1D]/85'
            }`}
          >
            {entry.targetNote}
          </p>
        ) : null}

        <p className="mt-1 font-handwriting text-[15px] text-[#7A5F3D]/85">
          — {entry.createdBy?.trim() || 'Mulo & Windy'}
        </p>
      </button>

      <button
        type="button"
        disabled={isMutating}
        onClick={() => void handleDelete()}
        aria-label="Delete wish"
        className="mt-0.5 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center text-[#231F1D]/45 transition-all duration-150 hover:text-[#8B261D] active:scale-[0.96] disabled:opacity-50"
      >
        <X className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
      </button>
    </div>
  );
}

export function BookFocusWorkingZone({
  focusMode,
  items,
  onDismiss,
  onCreateItem,
  onUpdateItem,
  onToggleStatus,
  onDeleteItem,
}: BookFocusWorkingZoneProps) {
  const dock = useVisualViewportDock(focusMode !== null);

  if (!focusMode) {
    return null;
  }

  const targetEntry =
    focusMode.type === 'inspect-entry'
      ? items.find((item) => item.id === focusMode.entryId)
      : undefined;

  if (focusMode.type === 'inspect-entry' && !targetEntry) {
    return null;
  }

  const isCompactViewport = dock.isKeyboardOpen && dock.viewportHeight < 250;
  const panelKey =
    focusMode.type === 'inspect-entry'
      ? `inspect:${focusMode.entryId}`
      : 'create';

  return (
    <div
      data-book-focus-mode={focusMode.type}
      className="fixed inset-0 z-20 overflow-hidden"
    >
      <button
        type="button"
        aria-label="Exit focus zoom"
        onClick={onDismiss}
        className="absolute inset-0 bg-[#0E0D0C]/35 backdrop-blur-[5px] transition-opacity duration-200"
      />

      <div
        style={
          dock.isKeyboardOpen
            ? {
                top: `${dock.topPx}px`,
                maxHeight: `${dock.maxHeightPx}px`,
              }
            : undefined
        }
        className={`pointer-events-none fixed inset-x-0 z-30 flex justify-center px-3 sm:px-6 ${
          dock.isKeyboardOpen ? '' : 'top-1/2 -translate-y-1/2'
        }`}
      >
        <div
          key={panelKey}
          onClick={(event) => event.stopPropagation()}
          className="pointer-events-auto w-full max-w-[540px] overflow-hidden border border-[#A68A64]/60 bg-[#F4F2EE] px-4 py-3 shadow-[0_12px_36px_rgba(0,0,0,0.38)] sm:px-6 sm:py-4"
        >
          {focusMode.type === 'create' ? (
            <CreateWorkingCard
              isCompactViewport={isCompactViewport}
              onDismiss={onDismiss}
              onCreateItem={onCreateItem}
            />
          ) : targetEntry ? (
            <InspectWorkingCard
              entry={targetEntry}
              isCompactViewport={isCompactViewport}
              onDismiss={onDismiss}
              onUpdateItem={onUpdateItem}
              onToggleStatus={onToggleStatus}
              onDeleteItem={onDeleteItem}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
