import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createAuthService } from './authServiceCore.js';
import { api, isNetworkError, isRemoteApiConfigured, setApiToken } from './apiService.js';
import { getDeviceTimezone } from './dateUtils.js';

const sessionStorage = Platform.OS === 'web'
  ? {
    getItemAsync: (key) => AsyncStorage.getItem(key),
    setItemAsync: (key, value) => AsyncStorage.setItem(key, value),
    deleteItemAsync: (key) => AsyncStorage.removeItem(key),
  }
  : SecureStore;
const authService = createAuthService({ storage: AsyncStorage, secureStore: sessionStorage, crypto: Crypto });
const TOKEN_KEY = 'sprache_api_token_v1';
const REMOTE_USER_KEY = '@sprache/api/user-v1';

function normalizeRemoteUser(user) {
  const level = user.level || 'A1';
  return {
    ...user,
    level: level.startsWith('Nivel ') ? level : `Nivel ${level}`,
    dailyGoal: user.dailyGoal ?? user.dailyGoalMinutes ?? 10,
    sessions: Array.isArray(user.sessions) ? user.sessions : [],
    failedWords: user.failedWords && typeof user.failedWords === 'object' ? user.failedWords : {},
    wordProgress: user.wordProgress && typeof user.wordProgress === 'object' ? user.wordProgress : {},
    learningProgress: user.learningProgress || { readings: {}, theory: {}, pronunciation: {} },
  };
}

export async function cacheRemoteUser(user, { preserveDraft = false } = {}) {
  const { isOfflineSnapshot, ...serverUser } = user;
  const normalizedUser = normalizeRemoteUser(serverUser);
  if (preserveDraft) {
    const storedUser = await AsyncStorage.getItem(REMOTE_USER_KEY);
    if (storedUser) {
      let previousUser = {};
      try {
        previousUser = JSON.parse(storedUser) || {};
      } catch {
        // Caché dañada: se descarta y manda el servidor.
      }
      normalizedUser.activeLessonProgress = normalizedUser.activeLessonProgress
        ?? previousUser.activeLessonProgress
        ?? null;
    }
  }
  await AsyncStorage.setItem(REMOTE_USER_KEY, JSON.stringify(normalizedUser));
  return normalizedUser;
}

const tokenStore = sessionStorage; // SecureStore en móvil; AsyncStorage en web, donde SecureStore no existe

/**
 * El servidor cuenta rachas y metas en la zona horaria del usuario. Si el dispositivo está en
 * otra zona (viaje, cuenta creada en otro equipo) se actualiza para que ambos lados coincidan.
 */
async function syncTimezone(user) {
  const timezone = getDeviceTimezone();
  if (!timezone || user.timezone === timezone) return user;
  try {
    const response = await api.put('/auth/profile', { timezone });
    return response.user || user;
  } catch (error) {
    console.error('No se pudo sincronizar la zona horaria.', error);
    return user;
  }
}

async function saveRemoteSession({ token, user }) {
  setApiToken(token);
  await tokenStore.setItemAsync(TOKEN_KEY, token);
  return cacheRemoteUser(await syncTimezone(user));
}

async function register(credentials) {
  if (!isRemoteApiConfigured) return authService.register(credentials);
  const response = await api.post('/auth/register', {
    ...credentials,
    initialLevel: (credentials.level || 'A1').replace(/^Nivel\s+/i, ''),
    dailyGoalMinutes: Number(credentials.dailyGoal ?? credentials.dailyGoalMinutes ?? 10),
    timezone: getDeviceTimezone() || undefined,
  }, { maxRetries: 0 });
  return saveRemoteSession(response);
}

async function login(credentials) {
  if (!isRemoteApiConfigured) return authService.login(credentials);
  const response = await api.post('/auth/login', credentials, { maxRetries: 0 });
  return saveRemoteSession(response);
}

async function restoreSession() {
  if (!isRemoteApiConfigured) return authService.restoreSession();
  const token = await tokenStore.getItemAsync(TOKEN_KEY);
  if (!token) return null;
  setApiToken(token);
  try {
    // Renueva el token en cada arranque: una sesión en uso no caduca y un token antiguo deja de circular.
    const response = await api.post('/auth/refresh');
    if (response.token) {
      setApiToken(response.token);
      await tokenStore.setItemAsync(TOKEN_KEY, response.token);
    }
    return cacheRemoteUser(await syncTimezone(response.user), { preserveDraft: true });
  } catch (error) {
    if (error.status === 401) {
      await tokenStore.deleteItemAsync(TOKEN_KEY);
      await AsyncStorage.removeItem(REMOTE_USER_KEY);
      setApiToken(null);
      return null;
    }
    // Sin conexión: se muestra la última copia guardada del servidor, marcada como tal.
    // Solo lectura de cortesía; las escrituras seguirán pidiendo conexión.
    if (isNetworkError(error)) {
      const cached = await AsyncStorage.getItem(REMOTE_USER_KEY);
      try {
        if (cached) return { ...JSON.parse(cached), isOfflineSnapshot: true };
      } catch {
        await AsyncStorage.removeItem(REMOTE_USER_KEY);
      }
    }
    throw error;
  }
}

async function updateStoredUser(update) {
  if (!isRemoteApiConfigured) return authService.updateStoredUser(update);
  const storedUser = await AsyncStorage.getItem(REMOTE_USER_KEY);
  if (!storedUser) throw new Error('No encontramos una cuenta remota activa.');
  return cacheRemoteUser(update(JSON.parse(storedUser)));
}

async function logout() {
  if (!isRemoteApiConfigured) return authService.logout();
  await tokenStore.deleteItemAsync(TOKEN_KEY);
  await AsyncStorage.removeItem(REMOTE_USER_KEY);
  setApiToken(null);
}

async function clearRemoteSession() {
  await tokenStore.deleteItemAsync(TOKEN_KEY);
  await AsyncStorage.removeItem(REMOTE_USER_KEY);
  setApiToken(null);
}

/** Borra la cuenta y todos sus datos (servidor y dispositivo). Requiere la contraseña actual. */
async function deleteAccount(password) {
  if (!isRemoteApiConfigured) return authService.deleteAccount(password);
  await api.delete('/auth/account', { password });
  await clearRemoteSession();
}

/** Copia de todos los datos de la cuenta (sin contraseña), para que el usuario los conserve. */
async function exportAccountData() {
  if (isRemoteApiConfigured) return api.get('/auth/export');
  const user = await authService.restoreSession();
  return { exportedAt: new Date().toISOString(), format: 'sprache-export-v1', user };
}

async function requestPasswordReset(email) {
  if (!isRemoteApiConfigured) return authService.requestPasswordReset(email);
  const response = await api.post('/auth/forgot-password', { email });
  return response.resetToken;
}

async function resetPassword({ email, token, newPassword }) {
  if (!isRemoteApiConfigured) return authService.resetPassword(email, token, newPassword);
  return api.post('/auth/reset-password', { email, token, newPassword });
}

export { register, login, restoreSession, updateStoredUser, logout, deleteAccount, exportAccountData, clearRemoteSession, requestPasswordReset, resetPassword };