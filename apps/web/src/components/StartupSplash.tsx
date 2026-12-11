'use client';

import React, { useEffect, useState } from 'react';

export function StartupSplash() {
  const [phase, setPhase] = useState<'show' | 'fade' | 'done'>('done');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || sessionStorage.getItem('echo_splashed') === '1') {
      return;
    }
    sessionStorage.setItem('echo_splashed', '1');
    setPhase('show');
    const t1 = setTimeout(() => setPhase('fade'), 280);
    const t2 = setTimeout(() => setPhase('done'), 520);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  if (phase === 'done') return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[var(--echo-elevated)] transition-opacity duration-240 ease-out ${
        phase === 'fade' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center gap-3 animate-echo-scale-in">
        <div className="w-14 h-14 rounded-2xl bg-[var(--echo-surface)] border border-[var(--echo-border)] shadow-sm flex items-center justify-center">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none">
            <rect x="2" y="9" width="2.2" height="6" rx="1.1" fill="var(--echo-accent)" className="animate-pulse" />
            <rect x="6.5" y="5" width="2.2" height="14" rx="1.1" fill="var(--echo-accent)" />
            <rect x="11" y="3" width="2.2" height="18" rx="1.1" fill="var(--echo-text)" />
            <rect x="15.5" y="7" width="2.2" height="10" rx="1.1" fill="var(--echo-accent)" />
            <rect x="20" y="10" width="2.2" height="4" rx="1.1" fill="var(--echo-accent)" className="animate-pulse" />
          </svg>
        </div>
        <span className="text-sm font-bold tracking-[0.22em] text-[var(--echo-text)]">WOBELI</span>
      </div>
    </div>
  );
}
