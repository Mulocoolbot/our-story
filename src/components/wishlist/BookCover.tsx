'use client';

interface BookCoverProps {
  isInteractive?: boolean;
  onOpen?: () => void;
}

export function BookCover({ isInteractive = false, onOpen }: BookCoverProps) {
  const interactiveClasses = isInteractive
    ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]'
    : '';

  const content = (
    <div className="book-leather-grain relative flex h-full w-full overflow-hidden rounded-r-[10px] rounded-l-[3px] border border-[#A68A64]/35 bg-gradient-to-br from-[#231813] via-[#1C130F] to-[#170F0C] shadow-[0_24px_54px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,244,225,0.08)]">
      {/* Dimensional leather spine on left */}
      <div
        aria-hidden="true"
        className="relative flex h-full w-7 shrink-0 flex-col justify-between border-r border-[#0D0806] bg-gradient-to-r from-[#130C09] via-[#2A1D16] to-[#160F0B] py-10 sm:w-9"
      >
        <div className="h-px w-full bg-[#A68A64]/35" />
        <div className="h-px w-full bg-[#A68A64]/35" />
        <div className="h-px w-full bg-[#A68A64]/35" />
        <div className="h-px w-full bg-[#A68A64]/35" />
      </div>

      {/* Main cover board */}
      <div className="relative flex flex-1 flex-col items-center justify-between p-5 sm:p-8">
        {/* Stitched perimeter border */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-[4px] border border-dashed border-[#A68A64]/30 sm:inset-4"
        />

        {/* Muted brass corner brackets */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-4 h-3.5 w-3.5 border-l border-t border-[#C8A97E]/65 sm:left-5 sm:top-5"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-4 top-4 h-3.5 w-3.5 border-r border-t border-[#C8A97E]/65 sm:right-5 sm:top-5"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-4 left-4 h-3.5 w-3.5 border-b border-l border-[#C8A97E]/65 sm:bottom-5 sm:left-5"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-4 right-4 h-3.5 w-3.5 border-b border-r border-[#C8A97E]/65 sm:bottom-5 sm:right-5"
        />

        <span className="pt-2 font-mono text-[9px] uppercase tracking-[0.28em] text-[#C8A97E]/75">
          FOLIO ARCHIVE
        </span>

        {/* Old Money Brass Foil Emboss Centerpiece */}
        <div className="my-auto flex flex-col items-center px-3 text-center">
          <h2 className="font-serif text-4xl tracking-[0.04em] text-[#F4F2EE] drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)] sm:text-5xl">
            Our Story
          </h2>

          <div
            aria-hidden="true"
            className="my-4 flex w-40 items-center gap-3 sm:w-48"
          >
            <span className="h-px flex-1 bg-[#A68A64]/50" />
            <span className="h-1.5 w-1.5 rotate-45 bg-[#C8A97E]" />
            <span className="h-px flex-1 bg-[#A68A64]/50" />
          </div>

          <p className="font-calligraphy text-3xl text-[#C8A97E] drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)] sm:text-4xl">
            Mulo &amp; Windy
          </p>
        </div>

        <div className="flex flex-col items-center gap-1.5 pb-2">
          <span className="font-mono text-[9px] uppercase tracking-[0.26em] text-[#A68A64]/75">
            PRIVATE WISHLIST LEDGER
          </span>
          {isInteractive ? (
            <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-[#F4F2EE]/55">
              CLICK COVER TO OPEN
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );

  if (isInteractive && onOpen) {
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-label="Open leather-bound wishlist book"
        className={`block h-full w-full text-left ${interactiveClasses}`}
      >
        {content}
      </button>
    );
  }

  return content;
}
