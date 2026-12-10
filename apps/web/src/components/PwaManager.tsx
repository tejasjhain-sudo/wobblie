'use client';

import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PwaManager() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
      refreshing = true;
      window.location.reload();
    });

    const registerSw = async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        const activateWaiting = (worker: ServiceWorker | null) => {
          if (!worker) return;
          const activeTag = document.activeElement?.tagName;
          if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
            worker.postMessage({ type: 'SKIP_WAITING' });
          }
        };

        if (reg.waiting) activateWaiting(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              activateWaiting(installing);
            }
          });
        });

        const onVisibility = () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => {});
          }
        };
        document.addEventListener('visibilitychange', onVisibility);
        return () => document.removeEventListener('visibilitychange', onVisibility);
      } catch {
        // ignore registration errors in unsupported contexts
      }
    };

    registerSw();
  }, []);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  if (!installPrompt || dismissed) return null;

  async function handleInstall() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }

  return (
    <div className="fixed bottom-20 sm:bottom-4 right-4 z-50 flex items-center gap-3 rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] px-4 py-2.5 shadow-lg">
      <button
        type="button"
        onClick={handleInstall}
        className="flex items-center gap-2 text-xs font-semibold text-[var(--echo-accent)] hover:underline"
      >
        <Download className="w-4 h-4" />
        <span>Install ECHO App</span>
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss install prompt"
        className="p-1 rounded-lg text-[var(--echo-muted)] hover:bg-[var(--echo-elevated)]"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
