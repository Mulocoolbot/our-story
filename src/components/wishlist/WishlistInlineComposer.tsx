'use client';

import { useState, type FormEvent } from 'react';
import type { WishlistCategory } from '@/data/wishlist.config';
import type {
  CreateWishlistItemInput,
  WishlistMutationResult,
} from '@/store/useMuseumStore';

interface WishlistInlineComposerProps {
  curatorName: string;
  onCancel: () => void;
  onSubmitEntry: (
    input: CreateWishlistItemInput
  ) => Promise<WishlistMutationResult>;
}

const CATEGORY_OPTIONS: readonly { value: WishlistCategory; label: string }[] = [
  { value: 'place', label: 'Place' },
  { value: 'activity', label: 'Activity' },
  { value: 'food', label: 'Food' },
  { value: 'milestone', label: 'Milestone' },
];

export function WishlistInlineComposer({
  curatorName,
  onCancel,
  onSubmitEntry,
}: WishlistInlineComposerProps) {
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState<WishlistCategory>('place');
  const [targetNote, setTargetNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMessage('Write a title on the first line before inking.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    const result = await onSubmitEntry({
      title: trimmedTitle,
      location: location.trim(),
      category,
      targetNote: targetNote.trim(),
    });

    if (!result.ok) {
      setSubmitting(false);
      setErrorMessage(result.error ?? 'Unable to ink entry onto ledger.');
      return;
    }

    setSubmitting(false);
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="flex h-full flex-col justify-between"
    >
      <div>
        <div className="flex items-center justify-between border-b border-[#1A1A1A]/15 pb-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8F724D]">
            NEW INSCRIPTION
          </span>
          <span className="font-handwriting text-base text-[#231F1D]/65">
            — {curatorName}
          </span>
        </div>

        <div className="mt-2 space-y-2">
          <div>
            <label
              htmlFor="wishlist-title-input"
              className="block font-mono text-[9px] uppercase tracking-[0.18em] text-[#1A1A1A]/55"
            >
              Desire / Memory Title
            </label>
            <input
              id="wishlist-title-input"
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              required
              autoFocus
              placeholder="Autumn train through Kyoto hills..."
              className="w-full border-b border-[#1A1A1A]/25 bg-transparent py-0.5 font-handwriting text-[23px] leading-[32px] text-[#231F1D] placeholder:text-[#231F1D]/35 focus:border-[#A68A64] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="wishlist-location-input"
              className="block font-mono text-[9px] uppercase tracking-[0.18em] text-[#1A1A1A]/55"
            >
              Location
            </label>
            <input
              id="wishlist-location-input"
              type="text"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              maxLength={120}
              placeholder="Kyoto, Japan"
              className="w-full border-b border-[#1A1A1A]/20 bg-transparent py-0.5 font-handwriting text-[18px] leading-[32px] text-[#231F1D] placeholder:text-[#231F1D]/35 focus:border-[#A68A64] focus:outline-none"
            />
          </div>

          <div>
            <span className="block font-mono text-[9px] uppercase tracking-[0.18em] text-[#1A1A1A]/55">
              Category
            </span>
            <div
              role="radiogroup"
              aria-label="Wishlist category"
              className="mt-1 flex flex-wrap gap-1.5"
            >
              {CATEGORY_OPTIONS.map((option) => {
                const isSelected = category === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setCategory(option.value)}
                    className={`min-h-[44px] border px-3 font-mono text-[10px] uppercase tracking-[0.16em] transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64] ${
                      isSelected
                        ? 'border-[#8F724D] bg-[#A68A64]/18 text-[#231F1D]'
                        : 'border-[#1A1A1A]/18 bg-transparent text-[#1A1A1A]/60 hover:border-[#A68A64]'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="wishlist-note-input"
              className="block font-mono text-[9px] uppercase tracking-[0.18em] text-[#1A1A1A]/55"
            >
              Handwritten Note
            </label>
            <textarea
              id="wishlist-note-input"
              rows={3}
              value={targetNote}
              onChange={(event) => setTargetNote(event.target.value)}
              maxLength={400}
              placeholder="Before the morning mist clears, with warm tea in hand..."
              className="w-full resize-none border-b border-[#1A1A1A]/20 bg-transparent py-0.5 font-handwriting text-[18px] leading-[32px] text-[#231F1D] placeholder:text-[#231F1D]/35 focus:border-[#A68A64] focus:outline-none"
            />
          </div>
        </div>

        {errorMessage ? (
          <p
            role="alert"
            className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#8B261D]"
          >
            {errorMessage}
          </p>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-[#1A1A1A]/15 pt-2.5">
        <button
          type="button"
          disabled={submitting}
          onClick={onCancel}
          className="min-h-[44px] border border-[#1A1A1A]/25 px-3.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#1A1A1A]/75 transition-all duration-150 hover:border-[#1A1A1A] active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
        >
          PUT QUILL BACK
        </button>

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[44px] border border-[#8F724D] bg-[#231813] px-4 font-mono text-[10px] uppercase tracking-[0.2em] text-[#F4F2EE] transition-all duration-150 hover:bg-[#170F0C] active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
        >
          {submitting ? 'INKING...' : 'INK ENTRY'}
        </button>
      </div>
    </form>
  );
}
