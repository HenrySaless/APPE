export const AUTH_STORAGE_KEY = "appePortalSession";

export function getStoredSession(storage = globalThis.localStorage) {
  if (!storage) return null;
  try {
    return JSON.parse(storage.getItem(AUTH_STORAGE_KEY)) || null;
  } catch {
    return null;
  }
}

export function setStoredSession(session, storage = globalThis.localStorage) {
  if (!storage) return;
  storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

export function clearStoredSession(storage = globalThis.localStorage) {
  if (!storage) return;
  storage.removeItem(AUTH_STORAGE_KEY);
}
