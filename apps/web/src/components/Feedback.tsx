'use client';

import React from 'react';

export function PostSkeleton() {
  return (
    <div className="bg-[#FFFFFF] border border-[#E5E5E1] rounded-[12px] p-5 space-y-3 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-[#E5E5E1]" />
        <div className="space-y-1.5">
          <div className="w-28 h-3 bg-[#E5E5E1] rounded" />
          <div className="w-16 h-2.5 bg-[#E5E5E1]/70 rounded" />
        </div>
      </div>
      <div className="w-3/4 h-4 bg-[#E5E5E1] rounded" />
      <div className="space-y-1.5">
        <div className="w-full h-3 bg-[#E5E5E1]/80 rounded" />
        <div className="w-5/6 h-3 bg-[#E5E5E1]/80 rounded" />
      </div>
    </div>
  );
}

export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 bg-[#191A18] text-white text-xs font-medium px-4 py-2.5 rounded-[10px] border border-[#E5E5E1]/20"
    >
      {message}
    </div>
  );
}
