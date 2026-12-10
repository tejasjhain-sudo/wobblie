'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';

export function Lightbox({
  urls,
  initialIndex = 0,
  alt = 'Post media',
  onClose,
}: {
  urls: string[];
  initialIndex?: number;
  alt?: string;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    setIndex(initialIndex);
    setZoomed(false);
  }, [initialIndex]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') {
        setZoomed(false);
        setIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        setZoomed(false);
        setIndex((i) => Math.min(urls.length - 1, i + 1));
      } else if (e.key === '+' || e.key === '=') {
        setZoomed(true);
      } else if (e.key === '-') {
        setZoomed(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [urls.length, onClose]);

  if (!urls.length) return null;
  const current = urls[index] ?? urls[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Media viewer"
      className="fixed inset-0 w-screen h-[100dvh] z-[120] bg-black/92 backdrop-blur-md flex flex-col justify-between p-3 sm:p-6 animate-echo-scale-in"
      onClick={onClose}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const diff = touchStartX.current - endX;
        if (diff > 45 && index < urls.length - 1) {
          setZoomed(false);
          setIndex((i) => i + 1);
        } else if (diff < -45 && index > 0) {
          setZoomed(false);
          setIndex((i) => i - 1);
        }
        touchStartX.current = null;
      }}
    >
      {/* Top Controls */}
      <div
        className="flex items-center justify-between gap-3 text-white z-10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-xs font-medium px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-sm tabular-nums">
          {urls.length > 1 ? `${index + 1} / ${urls.length}` : 'Media'}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
            className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            {zoomed ? <ZoomOut className="w-5 h-5" /> : <ZoomIn className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close media viewer"
            className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Image Stage */}
      <div
        className="relative flex-1 flex items-center justify-center overflow-auto my-2"
        onClick={(e) => {
          e.stopPropagation();
          setZoomed((z) => !z);
        }}
      >
        <img
          src={current}
          alt={alt}
          className={`max-h-[80vh] rounded-xl object-contain transition-transform duration-200 select-none ${
            zoomed ? 'scale-150 cursor-zoom-out' : 'max-w-full cursor-zoom-in'
          }`}
        />

        {urls.length > 1 && index > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomed(false);
              setIndex((i) => Math.max(0, i - 1));
            }}
            aria-label="Previous image"
            className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        {urls.length > 1 && index < urls.length - 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomed(false);
              setIndex((i) => Math.min(urls.length - 1, i + 1));
            }}
            aria-label="Next image"
            className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Bottom Caption & Dots */}
      <div className="flex flex-col items-center gap-2 text-white/80 text-xs" onClick={(e) => e.stopPropagation()}>
        {urls.length > 1 && (
          <div className="flex items-center gap-1.5">
            {urls.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`View image ${i + 1}`}
                onClick={() => {
                  setZoomed(false);
                  setIndex(i);
                }}
                className={`h-1.5 rounded-full transition-all ${
                  i === index ? 'w-5 echo-gradient-bg' : 'w-1.5 bg-white/40 hover:bg-white/70'
                }`}
              />
            ))}
          </div>
        )}
        <p className="truncate max-w-lg text-center">{alt} · Click image to zoom · Esc to close</p>
      </div>
    </div>
  );
}
