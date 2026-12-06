import Image from 'next/image';
import type { WishlistItem } from '@/data/wishlist.config';

interface WishlistCardProps {
  item: WishlistItem;
}

export function WishlistCard({ item }: WishlistCardProps) {
  const isUnlocked = item.status === 'unlocked';

  return (
    <article className="flex flex-col justify-between border border-stone-border bg-gallery-stone p-6 transition-colors duration-150 hover:border-charcoal-ink">
      <div>
        <div className="flex items-center justify-between gap-3 border-b border-stone-border pb-3">
          <span className="font-mono text-xs uppercase tracking-[0.18em] text-ink-muted tabular-nums">
            {item.serialCode}
          </span>

          <span
            className={`inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] ${
              isUnlocked ? 'text-muted-brass' : 'text-ink-muted'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                isUnlocked ? 'bg-muted-brass' : 'bg-ink-muted/50'
              }`}
            />
            <span>{isUnlocked ? 'UNLOCKED' : 'UPCOMING'}</span>
          </span>
        </div>

        {item.imageUrl ? (
          <div className="relative mt-5 aspect-[16/10] w-full overflow-hidden border border-stone-border bg-[#ebe7df]">
            <Image
              src={item.imageUrl}
              alt={item.title}
              fill
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              className="object-cover"
            />
          </div>
        ) : null}

        <h2 className="mt-5 font-serif text-2xl tracking-tight text-balance text-charcoal-ink">
          {item.title}
        </h2>

        <p className="mt-3 max-w-[65ch] text-[15px] leading-relaxed text-ink-muted">
          {item.targetNote}
        </p>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-stone-border pt-4 font-mono text-[11px] uppercase tracking-[0.14em]">
        <div>
          <dt className="text-ink-muted">Location</dt>
          <dd className="mt-1 text-charcoal-ink">{item.location}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Category</dt>
          <dd className="mt-1 text-charcoal-ink">{item.category}</dd>
        </div>
        {item.completedDate ? (
          <div className="col-span-2 border-t border-stone-border pt-3">
            <dt className="text-ink-muted">Recorded Date</dt>
            <dd className="mt-1 text-charcoal-ink tabular-nums">
              {item.completedDate}
            </dd>
          </div>
        ) : null}
      </dl>
    </article>
  );
}
