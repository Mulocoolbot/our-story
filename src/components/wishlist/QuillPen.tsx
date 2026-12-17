'use client';

interface QuillPenProps {
  isWritingMode: boolean;
  isBookOpen: boolean;
  onToggleWritingMode: () => void;
}

export function QuillPen({
  isWritingMode,
  isBookOpen,
  onToggleWritingMode,
}: QuillPenProps) {
  const tooltipText = isWritingMode ? 'PUT QUILL BACK' : 'WRITE ENTRY';

  const containerPositionClass = !isBookOpen
    ? 'z-0 pointer-events-none opacity-0 translate-y-12 translate-x-2 rotate-[18deg] scale-95'
    : isWritingMode
      ? 'z-30 opacity-100 -right-2 -top-6 translate-x-0 translate-y-[76px] -rotate-[14deg] scale-100 md:right-3 md:top-4 md:translate-y-[88px] md:-rotate-[18deg]'
      : 'z-0 opacity-100 right-3 -top-11 translate-y-0 rotate-[25deg] scale-95 hover:-translate-y-2 hover:rotate-[28deg] md:right-6 md:-top-14 md:scale-100';

  return (
    <button
      type="button"
      onClick={onToggleWritingMode}
      aria-label={isWritingMode ? 'Return quill pen behind book' : 'Write new wishlist entry with quill pen'}
      aria-pressed={isWritingMode}
      className={`group absolute min-h-[44px] min-w-[44px] cursor-pointer select-none transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64] ${containerPositionClass}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap border border-[#A68A64]/45 bg-[#141312]/95 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.22em] text-[#F4F2EE] opacity-0 transition-all duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 ${
          isWritingMode ? 'rotate-[14deg] md:rotate-[18deg]' : '-rotate-[25deg]'
        }`}
      >
        {tooltipText}
      </span>

      <svg
        viewBox="0 0 96 220"
        className="h-36 w-16 drop-shadow-[0_10px_14px_rgba(0,0,0,0.45)] md:h-48 md:w-20"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="quillPlumeFill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F2EAD9" />
            <stop offset="48%" stopColor="#EAE0CF" />
            <stop offset="82%" stopColor="#D6BE99" />
            <stop offset="100%" stopColor="#C8A97E" />
          </linearGradient>
          <linearGradient id="quillVaneShadow" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#C8A97E" stopOpacity="0.45" />
            <stop offset="50%" stopColor="#EAE0CF" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#A68A64" stopOpacity="0.5" />
          </linearGradient>
          <linearGradient id="quillBrassNib" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#D5BC94" />
            <stop offset="50%" stopColor="#A68A64" />
            <stop offset="100%" stopColor="#70593D" />
          </linearGradient>
        </defs>

        {/* Outer feathered vane with organic notches */}
        <path
          d="M66 6 C78 24, 83 50, 77 76 L71 79 L76 85 C72 106, 63 128, 52 146 L46 144 C36 124, 30 98, 33 70 L39 67 L34 61 C38 38, 49 18, 66 6 Z"
          fill="url(#quillPlumeFill)"
          stroke="#A68A64"
          strokeOpacity="0.5"
          strokeWidth="0.9"
        />

        {/* Subtle dual-tone vane shading */}
        <path
          d="M65 9 C56 42, 50 96, 48 145 C60 128, 69 106, 74 84 L70 79 L75 75 C80 51, 76 26, 65 9 Z"
          fill="url(#quillVaneShadow)"
        />

        {/* Delicate feather barb striations */}
        <g stroke="#9D825D" strokeOpacity="0.4" strokeWidth="0.7" fill="none">
          <path d="M58 28 L42 40" />
          <path d="M55 44 L36 56" />
          <path d="M53 60 L35 72" />
          <path d="M51 78 L34 90" />
          <path d="M50 96 L36 108" />
          <path d="M49 114 L39 124" />
          <path d="M60 32 L76 40" />
          <path d="M57 50 L77 58" />
          <path d="M55 68 L74 75" />
          <path d="M53 88 L71 96" />
          <path d="M51 106 L65 114" />
          <path d="M50 124 L59 130" />
        </g>

        {/* Central rachis / spine */}
        <path
          d="M65 10 C56 44, 50 98, 47 166"
          fill="none"
          stroke="#F7F1E5"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M65 10 C56 44, 50 98, 47 166"
          fill="none"
          stroke="#A68A64"
          strokeOpacity="0.45"
          strokeWidth="0.8"
          strokeLinecap="round"
        />

        {/* Brass ferrule collar */}
        <rect
          x="43.5"
          y="164"
          width="7"
          height="9"
          rx="1.2"
          transform="rotate(2 47 168)"
          fill="url(#quillBrassNib)"
          stroke="#5D4830"
          strokeWidth="0.6"
        />

        {/* Muted brass nib */}
        <path
          d="M44 173 L50 173 L52.5 186 L46.5 210 L41 186 Z"
          fill="url(#quillBrassNib)"
          stroke="#5D4830"
          strokeWidth="0.7"
        />

        {/* Nib breather hole & ink slit */}
        <circle cx="46.8" cy="187" r="1.35" fill="#1E1917" />
        <path d="M46.8 188.5 L46.5 208.5" stroke="#1E1917" strokeWidth="0.8" />

        {/* Sepia ink droplet accent at nib tip */}
        <path d="M45.3 205.5 L47.7 205.5 L46.5 211.5 Z" fill="#1E1917" />
      </svg>
    </button>
  );
}
