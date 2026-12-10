'use client';

import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function PostImageCarousel({
  urls,
  postId,
  onImageClick,
}: {
  urls: string[];
  postId: string;
  onImageClick?: (url: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const touchStartXRef = useRef<number | null>(null);

  if (!urls || urls.length === 0) return null;

  if (urls.length === 1) {
    return (
      <div className="pt-1">
        <button
          type="button"
          onClick={() => onImageClick?.(urls[0])}
          className="w-full overflow-hidden rounded-xl border border-[#E5E5E1] bg-[#F7F7F4] max-h-[520px] flex items-center justify-center"
        >
          <img
            src={urls[0]}
            alt="Post attachment"
            className="w-full max-h-[520px] object-contain hover:opacity-95 transition-opacity"
          />
        </button>
      </div>
    );
  }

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
        if (e.key === 'ArrowLeft') prev();
        if (e.key === 'ArrowRight') next();
      }}
      onTouchStart={(e) => {
        touchStartXRef.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartXRef.current === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
        const diff = touchStartXRef.current - endX;
        if (diff > 40) next();
        if (diff < -40) prev();
        touchStartXRef.current = null;
      }}
    >
      <div className="relative overflow-hidden rounded-xl border border-[#E5E5E1] bg-[#F7F7F4] h-[380px] sm:h-[440px] flex items-center justify-center">
        <button
          type="button"
          onClick={() => onImageClick?.(currentUrl)}
          className="w-full h-full flex items-center justify-center"
        >
          <img
            key={`${postId}-slide-${index}`}
            src={currentUrl}
            alt={`Post attachment ${index + 1} of ${total}`}
            className="w-full h-full object-contain transition-opacity duration-200"
          />
        </button>

        <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-[#191A18]/75 text-white text-[11px] font-medium">
          {index + 1} / {total}
        </div>

        {index > 0 && (
          <button
            type="button"
            onClick={prev}
            aria-label="Previous image"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-[#191A18]/70 text-white hover:bg-[#191A18] transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        {index < total - 1 && (
          <button
            type="button"
            onClick={next}
            aria-label="Next image"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-[#191A18]/70 text-white hover:bg-[#191A18] transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-center gap-1.5">
        {urls.map((_, i) => (
          <button
            key={`${postId}-dot-${i}`}
            type="button"
            aria-label={`Go to image ${i + 1}`}
            onClick={() => setIndex(i)}
            className={`h-1.5 rounded-full transition-all ${
              i === index ? 'w-4 bg-[#3457D5]' : 'w-1.5 bg-[#E5E5E1] hover:bg-[#777A76]'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
