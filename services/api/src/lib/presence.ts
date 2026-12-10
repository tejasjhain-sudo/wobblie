export type ActivityVisibility = 'EVERYONE' | 'CONNECTIONS' | 'NOBODY';

const activeSockets = new Map<string, Set<string>>();
const lastActiveMap = new Map<string, Date>();
const visibilityMap = new Map<string, ActivityVisibility>();

export function markUserOnline(userId: string, socketId: string): boolean {
  let set = activeSockets.get(userId);
  const wasOffline = !set || set.size === 0;
  if (!set) {
    set = new Set();
    activeSockets.set(userId, set);
  }
  set.add(socketId);
  lastActiveMap.set(userId, new Date());
  return wasOffline;
}

export function markUserOffline(userId: string, socketId: string): boolean {
  const set = activeSockets.get(userId);
  if (!set) return false;
  set.delete(socketId);
  if (set.size === 0) {
    activeSockets.delete(userId);
    lastActiveMap.set(userId, new Date());
    return true;
  }
  return false;
}

export function recordHeartbeat(userId: string): void {
  lastActiveMap.set(userId, new Date());
}

export function setActivityVisibility(userId: string, visibility: ActivityVisibility): void {
  visibilityMap.set(userId, visibility);
}

export function getActivityVisibility(userId: string): ActivityVisibility {
  return visibilityMap.get(userId) ?? 'EVERYONE';
}

export function getPresenceForViewer(params: {
  targetUserId: string;
  viewerUserId?: string;
  isConnected?: boolean;
  isBlocked?: boolean;
}): { isOnline: boolean; lastActiveAt: string | null } {
  const { targetUserId, viewerUserId, isConnected = false, isBlocked = false } = params;

  if (isBlocked) {
    return { isOnline: false, lastActiveAt: null };
  }

  const visibility = getActivityVisibility(targetUserId);
  const isSelf = viewerUserId === targetUserId;

  if (!isSelf) {
    if (visibility === 'NOBODY') {
      return { isOnline: false, lastActiveAt: null };
    }
    if (visibility === 'CONNECTIONS' && !isConnected) {
      return { isOnline: false, lastActiveAt: null };
    }
  }

  const sockets = activeSockets.get(targetUserId);
  const isOnline = Boolean(sockets && sockets.size > 0);
  const lastActive = lastActiveMap.get(targetUserId);

  return {
    isOnline,
    lastActiveAt: lastActive ? lastActive.toISOString() : null,
  };
}
