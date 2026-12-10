'use client';

import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Expand } from 'lucide-react';

export function PostImageCarousel({
  urls,
  postId,
  alt = 'Post attachment',
  onImageClick,
}: {
  urls: string[];
  postId: string;
  alt?: string;
  onImageClick?: (url: string, index: number) => void;
}) {
  const [index, setIndex] = useState(0);
  const [loadedMap, setLoadedMap] = useState<Record<number, boolean>>({});
  const touchStartXRef = useRef<number | null>(null);

  if (!urls || urls.length === 0) return null;

  const total = urls.length;
  const currentUrl = urls[index] ?? urls[0];

  function prev(e?: React.MouseEvent) {
    e?.stopPropagation();
    setIndex((i) => Math.max(0, i - 1));
  }

  function next(e?: React.MouseEvent) {
    e?.stopPropagation();
    setIndex((i) => Math.min(total - 1, i + 1));
  }

  return (
    <div
      className="pt-1 space-y-2 focus:outline-none"
      tabIndex={0}
      onKeyDown={(e) => {
        if (total <= 1) return;
        if (e.key === 'ArrowLeft') prev();
        if (e.key === 'ArrowRight') next();
      }}
      onTouchStart={(e) => {
        touchStartXRef.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (total <= 1 || touchStartXRef.current === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
        const diff = touchStartXRef.current - endX;
        if (diff > 40) next();
        if (diff < -40) prev();
        touchStartXRef.current = null;
      }}
    >
      <div className="group relative overflow-hidden rounded-2xl bg-[var(--echo-sunken)] ring-1 ring-inset ring-[var(--echo-border)] min-h-[240px] max-h-[520px] flex items-center justify-center">
        {/* Blurred colour-matched backdrop for letterboxed media */}
        <img
          src={currentUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-35"
        />

        {!loadedMap[index] && (
          <div className="absolute inset-0 bg-[var(--echo-elevated)] animate-pulse" aria-hidden="true" />
        )}

        <button
          type="button"
          onClick={() => onImageClick?.(currentUrl, index)}
          className="relative z-10 w-full flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--echo-accent)]"
          aria-label="Open full-screen media viewer"
        >
          <img
            key={`${postId}-slide-${index}`}
            src={currentUrl}
            alt={total > 1 ? `${alt} ${index + 1} of ${total}` : alt}
            loading="lazy"
            onLoad={() => setLoadedMap((m) => ({ ...m, [index]: true }))}
            className={`relative z-10 w-full max-h-[520px] object-contain transition-opacity duration-200 ${
              loadedMap[index] ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </button>

        <div className="pointer-events-none absolute bottom-2.5 right-2.5 z-20 opacity-0 group-hover:opacity-100 transition-opacity px-2.5 py-1 rounded-full bg-black/60 text-white text-[11px] font-medium inline-flex items-center gap-1">
          <Expand className="w-3 h-3" />
          <span>Expand</span>
        </div>

        {total > 1 && (
          <div className="absolute top-2.5 right-2.5 z-20 px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-semibold tabular-nums">
            {index + 1} / {total}
          </div>
        )}

        {total > 1 && index > 0 && (
          <button
            type="button"
            onClick={prev}
            aria-label="Previous image"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 min-w-[36px] min-h-[36px] rounded-full bg-black/60 text-white hover:bg-black/80 flex items-center justify-center transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        {total > 1 && index < total - 1 && (
          <button
            type="button"
            onClick={next}
            aria-label="Next image"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 min-w-[36px] min-h-[36px] rounded-full bg-black/60 text-white hover:bg-black/80 flex items-center justify-center transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {total > 1 && (
        <div className="flex items-center justify-center gap-1.5">
          {urls.map((_, i) => (
            <button
              key={`${postId}-dot-${i}`}
              type="button"
              aria-label={`Go to image ${i + 1}`}
              onClick={() => setIndex(i)}
              className={`h-1.5 rounded-full transition-all ${
                i === index
                  ? 'w-5 echo-gradient-bg'
                  : 'w-1.5 bg-[var(--echo-border-strong)] hover:bg-[var(--echo-muted)]'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
