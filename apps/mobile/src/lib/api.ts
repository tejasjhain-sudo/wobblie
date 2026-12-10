import * as SecureStore from 'expo-secure-store';

export const API_BASE = 'https://echo.flixstudios.in';
const TOKEN_KEY = 'echo_auth_token';

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setToken(token: string | null): Promise<void> {
  if (token) {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text };
  }

  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function uploadMedia(uri: string, mimeType = 'image/jpeg', purpose = 'post'): Promise<string> {
  const token = await getToken();
  const form = new FormData();
  form.append('file', {
    uri,
    name: `upload.${mimeType.split('/')[1] || 'jpg'}`,
    type: mimeType,
  } as any);
  form.append('purpose', purpose);

  const res = await fetch(`${API_BASE}/api/uploads/direct`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: form,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Upload failed');
  return data.key as string;
}
