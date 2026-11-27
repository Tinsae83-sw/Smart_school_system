import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { Platform } from 'react-native';

import { API_BASE } from '@/lib/teacher-api';

type TeacherUser = {
  user_id?: number;
  role?: string;
  full_name?: string;
  email?: string;
  [key: string]: unknown;
};

type LoginResponse = {
  token?: string;
  user?: TeacherUser;
  requiresOtp?: boolean;
  error?: string;
  message?: string;
};

type TeacherAuthValue = {
  token: string | null;
  user: TeacherUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<boolean>;
  saveSession: (result: LoginResponse) => Promise<void>;
  verifyOtp: (email: string, otp: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const TOKEN_KEY = 'teacher_token';
const AuthContext = createContext<TeacherAuthValue | null>(null);

async function getStoredToken() {
  if (Platform.OS === 'web') {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(TOKEN_KEY);
  }
  return SecureStore.getItemAsync(TOKEN_KEY);
}

async function storeToken(token: string | null) {
  if (Platform.OS === 'web') {
    if (typeof localStorage === 'undefined') return;
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
    return;
  }
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

async function postAuth(endpoint: string, payload: Record<string, string>) {
  const response = await fetch(`${API_BASE}/auth/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = (await response.json()) as LoginResponse;
  if (!response.ok) {
    throw new Error(result.error || result.message || 'Sign-in failed.');
  }
  return result;
}

export function TeacherAuthProvider({ children }: PropsWithChildren) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<TeacherUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getStoredToken()
      .then((savedToken) => {
        if (active) setToken(savedToken);
      })
      .catch((error: unknown) => {
        console.error('Unable to restore teacher session:', error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const acceptLogin = useCallback(async (result: LoginResponse) => {
    if (result.user?.role !== 'TEACHER') {
      throw new Error('This mobile portal is for teacher accounts.');
    }
    if (!result.token) {
      throw new Error('The server did not return a sign-in token.');
    }
    await storeToken(result.token);
    setToken(result.token);
    setUser(result.user);
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await postAuth('login', { email, password });
    if (result.requiresOtp) return true;
    await acceptLogin(result);
    return false;
  }, [acceptLogin]);

  const verifyOtp = useCallback(async (email: string, otp: string) => {
    const result = await postAuth('verify-otp', { email, otp });
    await acceptLogin(result);
  }, [acceptLogin]);

  const signOut = useCallback(async () => {
    if (token) {
      try {
        await fetch(`${API_BASE}/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Clear the local session even when the network is unavailable.
      }
    }
    await storeToken(null);
    setToken(null);
    setUser(null);
  }, [token]);

  const value = useMemo(
    () => ({ token, user, loading, signIn, saveSession: acceptLogin, verifyOtp, signOut }),
    [token, user, loading, signIn, acceptLogin, verifyOtp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useTeacherAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useTeacherAuth must be used within TeacherAuthProvider');
  return context;
}
