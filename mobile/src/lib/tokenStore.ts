import * as SecureStore from 'expo-secure-store';

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

/** Tokens belong to one clinic's server and are never sent to another. */
export interface SavedTokens {
  clinic: string;
  tokens: Tokens;
}

const KEY = 'physiotherapy.session';

/** Keychain on iPhone, Keystore-encrypted on Android. Stays on this device. */
const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export async function loadTokens(): Promise<SavedTokens | null> {
  try {
    const saved = JSON.parse((await SecureStore.getItemAsync(KEY, OPTIONS)) ?? 'null') as SavedTokens | null;
    return saved?.clinic && saved.tokens?.refreshToken ? saved : null;
  } catch {
    // Unreadable (e.g. the phone's keys changed): sign in again.
    return null;
  }
}

export async function saveTokens(value: SavedTokens): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(value), OPTIONS);
}

export async function clearTokens(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY, OPTIONS);
}
