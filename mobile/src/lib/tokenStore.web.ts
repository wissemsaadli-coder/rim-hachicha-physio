import type { SavedTokens } from './tokenStore';

export type { SavedTokens, Tokens } from './tokenStore';

/**
 * The browser version is only a preview for developers and tests; patients use
 * the website there. It has no secure storage, so the session ends with the tab.
 */
const KEY = 'physiotherapy.session';

export async function loadTokens(): Promise<SavedTokens | null> {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as SavedTokens | null;
  } catch {
    return null;
  }
}

export async function saveTokens(value: SavedTokens): Promise<void> {
  sessionStorage.setItem(KEY, JSON.stringify(value));
}

export async function clearTokens(): Promise<void> {
  sessionStorage.removeItem(KEY);
}
