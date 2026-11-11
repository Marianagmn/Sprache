import { initialUser } from '../data/user.js';
import { deriveProgress } from './progressService.js';
import { getMascotProgress } from './mascotRewardsService.js';

const ACCOUNTS_KEY = '@sprache/demo/accounts-v1';
const SESSION_KEY = 'sprache_demo_session_v1';

export function createAuthService({ storage, secureStore = storage, crypto, userDefaults = initialUser, deriveUserProgress = deriveProgress }) {
  async function readAccounts() {
    const storedAccounts = await storage.getItem(ACCOUNTS_KEY);
    if (!storedAccounts) {
      return [];
    }

    try {
      const accounts = JSON.parse(storedAccounts);
      return Array.isArray(accounts) ? accounts : [];
    } catch {
      await storage.removeItem(ACCOUNTS_KEY);
      return [];
    }
  }

  async function hashPassword(password, salt) {
    // PBKDF2-like implementation using SHA256 with 100,000 iterations
    // This is a temporary mitigation; production should use a proper KDF library
    const iterations = 100000;
    let hash = `${salt}:${password}`;
    for (let i = 0; i < iterations; i++) {
      hash = await crypto.digestStringAsync(
        crypto.CryptoDigestAlgorithm.SHA256,
        hash,
      );
    }
    return hash;
  }

  function hydrateUser(storedUser) {
    const user = {
      ...userDefaults,
      ...storedUser,
      placementAssessment: storedUser.placementAssessment || null,
      sessions: Array.isArray(storedUser.sessions)
        ? storedUser.sessions.map((session) => (
          session && Number.isFinite(session.durationSeconds)
            ? session
            : { ...(session || {}), durationSeconds: 0, durationSource: 'estimated' }
        ))
        : [],
      learningDayKeys: Array.isArray(storedUser.learningDayKeys) ? storedUser.learningDayKeys : [],
      totalLearningDays: Number.isFinite(storedUser.totalLearningDays) ? storedUser.totalLearningDays : 0,
      longestStreak: Number.isFinite(storedUser.longestStreak) ? storedUser.longestStreak : 0,
      mascot: {
        ...(userDefaults.mascot || {}),
        ...(storedUser.mascot || {}),
        unlockedAccessoryIds: Array.isArray(storedUser.mascot?.unlockedAccessoryIds)
          ? storedUser.mascot.unlockedAccessoryIds
          : [],
        selectedAccessories: storedUser.mascot?.selectedAccessories || {},
        newlyUnlockedAccessoryIds: Array.isArray(storedUser.mascot?.newlyUnlockedAccessoryIds)
          ? storedUser.mascot.newlyUnlockedAccessoryIds
          : [],
      },
      wordProgress: storedUser.wordProgress && typeof storedUser.wordProgress === 'object' ? storedUser.wordProgress : {},
      failedWords: storedUser.failedWords
        && typeof storedUser.failedWords === 'object'
        && !Array.isArray(storedUser.failedWords)
        ? storedUser.failedWords
        : {},
      learningProgress: storedUser.learningProgress
        && typeof storedUser.learningProgress === 'object'
        && !Array.isArray(storedUser.learningProgress)
        ? {
          readings: storedUser.learningProgress.readings || {},
          theory: storedUser.learningProgress.theory || {},
          pronunciation: storedUser.learningProgress.pronunciation || {},
        }
        : { readings: {}, theory: {}, pronunciation: {} },
      activeLessonProgress: storedUser.activeLessonProgress
        && typeof storedUser.activeLessonProgress === 'object'
        && !Array.isArray(storedUser.activeLessonProgress)
        ? storedUser.activeLessonProgress
        : null,
      preferences: {
        ...userDefaults.preferences,
        ...storedUser.preferences,
      },
    };

    return { ...user, ...deriveUserProgress(user), ...getMascotProgress(user, user.sessions) };
  }

  function toHex(bytes) {
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  async function register({ name, email, password, level = 'A1', dailyGoal = 10, motivation, placementAssessment = null }) {
    const normalizedName = name?.trim();
    const normalizedEmail = email?.trim().toLowerCase();

    if (!normalizedName || !normalizedEmail || !password) {
      throw new Error('Revisa los datos: necesitamos tu nombre, correo y contraseña para crear la cuenta.');
    }
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      throw new Error('Revisa el correo: debe tener un formato válido.');
    }
    if (password.length < 8) {
      throw new Error('La contraseña debe tener al menos 8 caracteres. Puedes actualizarla e intentarlo de nuevo.');
    }

    const accounts = await readAccounts();
    if (accounts.some((account) => account.email === normalizedEmail)) {
      throw new Error('Ya hay una cuenta con este correo. Si es tuya, puedes iniciar sesión.');
    }

    const salt = toHex(await crypto.getRandomBytesAsync(16));
    const user = {
      ...userDefaults,
      name: normalizedName,
      email: normalizedEmail,
      level: level?.startsWith('Nivel ') ? level : `Nivel ${level}`,
      placementAssessment,
      motivation: motivation || userDefaults.motivation || 'Viajar',
      dailyGoal,
      todayMinutes: 0,
      studiedMinutes: 0,
      learnedWords: 0,
      streak: 0,
      sessions: [],
      wordProgress: {},
      failedWords: {},
      preferences: {
        notificationsEnabled: false, // Default: not set by user
        hapticsEnabled: false, // Default: not set by user
      },
    };
    const account = {
      email: normalizedEmail,
      passwordSalt: salt,
      passwordHash: await hashPassword(password, salt),
      user,
    };

    await storage.setItem(ACCOUNTS_KEY, JSON.stringify([...accounts, account]));
    await secureStore.setItemAsync(SESSION_KEY, normalizedEmail);
    return user;
  }

  async function login({ email, password }) {
    const normalizedEmail = email?.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      throw new Error('Escribe tu correo y contraseña para iniciar sesión.');
    }

    const accounts = await readAccounts();
    const account = accounts.find((savedAccount) => savedAccount.email === normalizedEmail);
    if (!account) {
      throw new Error('No encontramos una cuenta con ese correo. Revisa los datos o crea una cuenta.');
    }

    const submittedHash = await hashPassword(password, account.passwordSalt);
    if (submittedHash !== account.passwordHash) {
      throw new Error('La contraseña no coincide. Revísala e inténtalo de nuevo.');
    }

    await secureStore.setItemAsync(SESSION_KEY, normalizedEmail);
    const user = hydrateUser(account.user);
    const updatedAccounts = [...accounts];
    updatedAccounts[accounts.indexOf(account)] = { ...account, user };
    await storage.setItem(ACCOUNTS_KEY, JSON.stringify(updatedAccounts));
    return user;
  }

  async function restoreSession() {
    const email = await secureStore.getItemAsync(SESSION_KEY);
    if (!email) {
      return null;
    }

    const accounts = await readAccounts();
    const account = accounts.find((savedAccount) => savedAccount.email === email);
    if (!account) {
      await secureStore.deleteItemAsync(SESSION_KEY);
      return null;
    }

    const restoredUser = hydrateUser(account.user);
    const updatedAccounts = [...accounts];
    updatedAccounts[accounts.indexOf(account)] = { ...account, user: restoredUser };
    await storage.setItem(ACCOUNTS_KEY, JSON.stringify(updatedAccounts));
    return restoredUser;
  }

  async function updateStoredUser(update) {
    const email = await secureStore.getItemAsync(SESSION_KEY);
    if (!email) {
      throw new Error('Inicia sesión para guardar los cambios.');
    }

    const accounts = await readAccounts();
    const accountIndex = accounts.findIndex((savedAccount) => savedAccount.email === email);
    if (accountIndex < 0) {
      throw new Error('No encontramos la cuenta local activa.');
    }

    const updatedUser = update(accounts[accountIndex].user);
    const updatedAccounts = [...accounts];
    updatedAccounts[accountIndex] = { ...updatedAccounts[accountIndex], user: updatedUser };
    await storage.setItem(ACCOUNTS_KEY, JSON.stringify(updatedAccounts));
    return updatedUser;
  }

  async function logout() {
    await secureStore.deleteItemAsync(SESSION_KEY);
  }

  async function deleteAccount(password) {
    const email = await secureStore.getItemAsync(SESSION_KEY);
    const accounts = await readAccounts();
    const account = accounts.find((savedAccount) => savedAccount.email === email);
    if (!email || !account) {
      throw new Error('No encontramos la cuenta local activa.');
    }
    if (await hashPassword(password || '', account.passwordSalt) !== account.passwordHash) {
      throw new Error('La contraseña no coincide. No se eliminó la cuenta.');
    }
    await storage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts.filter((savedAccount) => savedAccount.email !== email)));
    await secureStore.deleteItemAsync(SESSION_KEY);
  }

  const resetTokens = new Map();

  async function requestPasswordReset(email) {
    const normalizedEmail = (email || '').trim().toLowerCase();
    const accounts = await readAccounts();
    const account = accounts.find((savedAccount) => savedAccount.email === normalizedEmail);
    if (!account) {
      throw new Error('No existe una cuenta registrada con ese correo.');
    }
    const token = Math.random().toString(36).substring(2, 10).toUpperCase();
    resetTokens.set(normalizedEmail, { token, expiresAt: Date.now() + 15 * 60 * 1000 });
    return token;
  }

  async function resetPassword(email, token, newPassword) {
    const normalizedEmail = (email || '').trim().toLowerCase();
    const entry = resetTokens.get(normalizedEmail);
    if (!entry || entry.token !== (token || '').trim().toUpperCase() || Date.now() > entry.expiresAt) {
      resetTokens.delete(normalizedEmail);
      throw new Error('El código de recuperación es inválido o ha expirado.');
    }
    if (!newPassword || newPassword.length < 6) {
      throw new Error('La contraseña debe tener al menos 6 caracteres.');
    }
    const accounts = await readAccounts();
    const accountIndex = accounts.findIndex((savedAccount) => savedAccount.email === normalizedEmail);
    if (accountIndex < 0) {
      throw new Error('No encontramos la cuenta.');
    }
    const passwordSalt = (crypto?.getRandomValues ? Array.from(crypto.getRandomValues(new Uint8Array(16))) : [1, 2, 3]).map((b) => b.toString(16).padStart(2, '0')).join('');
    const passwordHash = await hashPassword(newPassword, passwordSalt);
    accounts[accountIndex] = { ...accounts[accountIndex], passwordHash, passwordSalt };
    await storage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    resetTokens.delete(normalizedEmail);
  }

  return { register, login, restoreSession, updateStoredUser, logout, deleteAccount, requestPasswordReset, resetPassword };
}