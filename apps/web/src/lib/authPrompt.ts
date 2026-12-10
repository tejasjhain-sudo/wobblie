export function isAuthError(err: unknown): boolean {
  if (err && typeof err === 'object' && (err as any).status === 401) return true;
  if (err instanceof Error && /authentication required|not signed in|unauthorized/i.test(err.message)) {
    return true;
  }
  return false;
}

export function openAuthModal(options?: { mode?: 'login' | 'signup'; reason?: string }) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('echo:auth-required', { detail: options || {} }));
  }
}
