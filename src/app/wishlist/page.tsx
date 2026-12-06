import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { WishlistArchive } from '@/components/wishlist/WishlistArchive';
import { WISHLIST_ITEMS } from '@/data/wishlist.config';

function WishlistLedgerFallback() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="h-12 animate-pulse border-y border-stone-border bg-[#ebe7df]/50" />
      <div className="h-64 animate-pulse border border-stone-border bg-[#ebe7df]/50" />
    </div>
  );
}

export default function WishlistPage() {
  return (
    <main className="min-h-screen bg-gallery-stone px-6 py-10 text-charcoal-ink md:px-12 md:py-14">
      <div className="mx-auto max-w-6xl">
        <header className="pb-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-border pb-4">
            <Link
              href="/"
              className="min-h-[44px] inline-flex items-center gap-2 border border-stone-border px-4 py-2 font-mono text-xs uppercase tracking-[0.18em] text-charcoal-ink transition-all duration-150 hover:border-charcoal-ink active:scale-[0.98]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>RETURN TO MUSEUM</span>
            </Link>

            <span className="font-mono text-xs uppercase tracking-[0.2em] text-muted-brass tabular-nums">
              PAVILION 02 / FUTURE LEDGER
            </span>
          </div>

          <h1 className="mt-10 font-serif text-4xl tracking-tight text-balance md:text-6xl">
            THE FUTURE PAVILION
          </h1>
          <p className="mt-3 max-w-[60ch] text-[15px] leading-relaxed text-ink-muted md:text-base">
            A curated ledger of places to visit and moments yet to unfold.
          </p>
        </header>

        <section aria-label="Future Pavilion Ledger">
          <Suspense fallback={<WishlistLedgerFallback />}>
            <WishlistArchive items={WISHLIST_ITEMS} />
          </Suspense>
        </section>
      </div>
    </main>
  );
}
