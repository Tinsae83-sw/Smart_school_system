import { Platform } from 'react-native';
import Constants from 'expo-constants';

const RENDER_API_BASE = 'https://smart-school-system-1-kevh.onrender.com/api';
const LOCAL_API_PORT = 5000;

function devMachineHost(): string | null {
  // hostUri looks like "192.168.1.5:8081" — the machine running `expo start`.
  const hostUri = Constants.expoConfig?.hostUri ?? Constants.manifest?.debuggerHost;
  const host = hostUri?.split(':')[0];
  return host || null;
}

function localApiBase(): string {
  const host = devMachineHost();
  if (host) return `http://${host}:${LOCAL_API_PORT}/api`;
  // Fallback when hostUri is unavailable: Android emulator alias, else localhost.
  const fallback = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
  return `http://${fallback}:${LOCAL_API_PORT}/api`;
}

export const API_BASE = (
  process.env.EXPO_PUBLIC_API_BASE || (__DEV__ ? localApiBase() : RENDER_API_BASE)
).replace(/\/+$/, '');
