import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type PasswordChangePortal = 'teacher' | 'parent' | 'student';

export type PasswordChangeSession = {
  portal: PasswordChangePortal;
  token: string;
  user: Record<string, unknown>;
};

const SESSION_KEY = 'password_change_session';
const PORTALS: PasswordChangePortal[] = ['teacher', 'parent', 'student'];

async function readSession(): Promise<PasswordChangeSession | null> {
  if (Platform.OS === 'web') {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as PasswordChangeSession) : null;
  }
  const raw = await SecureStore.getItemAsync(SESSION_KEY);
  return raw ? (JSON.parse(raw) as PasswordChangeSession) : null;
}

export async function getPasswordChangeSession(): Promise<PasswordChangeSession | null> {
  try {
    const session = await readSession();
    if (!session || !PORTALS.includes(session.portal) || typeof session.token !== 'string') {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export async function setPasswordChangeSession(session: PasswordChangeSession): Promise<void> {
  const value = JSON.stringify(session);
  if (Platform.OS === 'web') {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(SESSION_KEY, value);
    return;
  }
  await SecureStore.setItemAsync(SESSION_KEY, value);
}

export async function clearPasswordChangeSession(): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(SESSION_KEY);
      return;
    }
    await SecureStore.deleteItemAsync(SESSION_KEY);
  } catch {
    // The local password-change session can be ignored when storage is unavailable.
  }
}
