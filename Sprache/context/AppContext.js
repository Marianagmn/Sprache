import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { clearRemoteSession, deleteAccount, exportAccountData, login, logout, register, restoreSession, updateStoredUser } from '../services/authService';
import { updateProfile } from '../services/profileService';
import { recordActivity, resetProgress } from '../services/progressService';
import { updateFailedWords } from '../services/lessonProgressService';
import { updateLearningProgress } from '../services/learningProgressService';
import { selectMascotAccessory } from '../services/mascotRewardsService';
import { api, isRemoteApiConfigured, setUnauthorizedHandler } from '../services/apiService';
import { cacheRemoteUser } from '../services/authService';
import {
  validateLessonCompletionResponse,
  validateFailedWordsResponse,
  validateMascotResponse,
  validateProfileUpdateResponse,
} from '../services/apiSchemaValidation';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const userUpdateQueue = useRef(Promise.resolve());

  const persistUserUpdate = useCallback((update) => {
    const operation = userUpdateQueue.current.then(() => updateStoredUser(update));
    userUpdateQueue.current = operation.catch((error) => {
      console.error('No se pudo guardar el progreso local.', error);
    });
    return operation;
  }, []);

  const [sessionError, setSessionError] = useState('');

  /** Recupera la sesión guardada. Con un fallo de red se conserva el token para poder reintentar. */
  const refreshSession = useCallback(async () => {
    setSessionError('');
    try {
      const restoredUser = await restoreSession();
      setUser(restoredUser);
      return restoredUser;
    } catch (error) {
      console.error('No se pudo restaurar la sesión del usuario.', error);
      setUser(null);
      setSessionError(error.message || 'No pudimos recuperar tu sesión. Inténtalo de nuevo.');
      return null;
    }
  }, []);

  // Si el servidor rechaza el token en mitad del uso (caducó o la cuenta se eliminó en otro
  // dispositivo), se cierra la sesión local y se explica por qué.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser((currentUser) => {
        if (!currentUser) return currentUser;
        void clearRemoteSession().catch((error) => console.error('No se pudo limpiar la sesión caducada.', error));
        setSessionError('Tu sesión caducó. Inicia sesión de nuevo para continuar.');
        return null;
      });
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let isMounted = true;
    refreshSession().finally(() => {
      if (isMounted) setIsLoading(false);
    });
    return () => {
      isMounted = false;
    };
  }, [refreshSession]);

  const completeActivity = async (session) => {
    if (isRemoteApiConfigured) {
      // Lo último del borrador debe llegar antes: el servidor usa su hora de inicio para validar la duración.
      await draftSync.current.running?.catch(() => {});
      draftSync.current.latest = undefined;
      if (!session.lessonId || !Array.isArray(session.answers)) {
        throw new Error('Falta la información de la lección para sincronizar el resultado.');
      }
      if (typeof session.completionId !== 'string' || !session.completionId) {
        throw new Error('Falta el identificador de idempotencia para sincronizar el resultado.');
      }
      const { completionId, ...completionPayload } = session;
      const response = await api.post(
        `/lessons/${encodeURIComponent(session.lessonId)}/complete`,
        completionPayload,
        { headers: { 'Idempotency-Key': completionId } },
      );
      validateLessonCompletionResponse(response);
      const updatedUser = await cacheRemoteUser(response.updatedUser);
      setUser(updatedUser);
      // En modo remoto el servidor es la autoridad: XP ganado y avisos de logros llegan calculados.
      return {
        ...updatedUser,
        xpGained: response.xpGained,
        unlockedAchievements: Array.isArray(response.unlockedAchievements) ? response.unlockedAchievements : null,
      };
    }
    const updatedUser = await persistUserUpdate((currentUser) => recordActivity(currentUser, session));
    setUser(updatedUser);
    return updatedUser;
  };

  // Sincronización del borrador con el servidor: solo viaja el estado más reciente y nunca
  // hay dos peticiones a la vez, aunque el usuario escriba rápido.
  const draftSync = useRef({ latest: undefined, running: null });
  const syncDraft = useCallback(() => {
    const state = draftSync.current;
    if (state.running) return state.running;
    state.running = (async () => {
      try {
        while (state.latest !== undefined) {
          const draft = state.latest;
          state.latest = undefined;
          if (draft) await api.put('/lessons/draft', draft);
          else await api.delete('/lessons/draft');
        }
      } finally {
        state.running = null;
      }
    })();
    return state.running;
  }, []);

  /**
   * Guarda la lección en curso. Siempre queda en el dispositivo al instante; con servidor también
   * se sube para retomarla tras cerrar sesión o en otro dispositivo. `flush` espera a que el
   * servidor la tenga (al salir de la lección); si falla, la copia del dispositivo sigue valiendo.
   */
  const saveLessonProgress = useCallback(async (progress, { flush = false } = {}) => {
    const updatedUser = await persistUserUpdate((currentUser) => ({
      ...currentUser,
      activeLessonProgress: progress,
    }));
    setUser(updatedUser);
    if (isRemoteApiConfigured) {
      draftSync.current.latest = progress || null;
      const syncing = syncDraft().catch((error) => {
        console.error('No se pudo sincronizar la lección en curso con el servidor.', error);
      });
      if (flush) await syncing;
    }
    return updatedUser;
  }, [persistUserUpdate, syncDraft]);

  const saveWordAttempt = useCallback(async (question, correct, persistRemotely = false) => {
    if (isRemoteApiConfigured && persistRemotely) {
      const response = await api.post('/progress/failed-word', { question, correct });
      validateFailedWordsResponse(response);
      const updatedUser = await persistUserUpdate((currentUser) => ({
        ...currentUser,
        failedWords: response.failedWords,
      }));
      setUser(updatedUser);
      return updatedUser;
    }
    const updatedUser = await persistUserUpdate((currentUser) => ({
      ...currentUser,
      failedWords: updateFailedWords(currentUser.failedWords, question, correct),
    }));
    setUser(updatedUser);
    return updatedUser;
  }, [persistUserUpdate, isRemoteApiConfigured]);

  const saveLearningProgress = useCallback(async (section, key, progress) => {
    if (isRemoteApiConfigured) {
      const response = await api.post('/progress/learning-module', {
        type: section,
        moduleId: key,
        payload: progress,
      });
      const updatedUser = await persistUserUpdate((currentUser) => ({
        ...currentUser,
        learningProgress: response.learningProgress,
      }));
      setUser(updatedUser);
      return updatedUser;
    }
    const updatedUser = await persistUserUpdate((currentUser) => ({
      ...currentUser,
      learningProgress: updateLearningProgress(currentUser.learningProgress, section, key, progress),
    }));
    setUser(updatedUser);
    return updatedUser;
  }, [persistUserUpdate]);

  const saveMascotAccessory = useCallback(async (slot, accessoryId) => {
    if (isRemoteApiConfigured) {
      const response = await api.put('/mascot/accessories', { slot, accessoryId });
      validateMascotResponse(response);
      const updatedUser = await persistUserUpdate((currentUser) => ({
        ...currentUser,
        mascot: response.mascot,
      }));
      setUser(updatedUser);
      return updatedUser;
    }
    const updatedUser = await persistUserUpdate((currentUser) => ({
      ...currentUser,
      mascot: selectMascotAccessory(currentUser.mascot, slot, accessoryId),
    }));
    setUser(updatedUser);
    return updatedUser;
  }, [persistUserUpdate]);

  const dismissMascotRewardNotice = useCallback(async () => {
    if (isRemoteApiConfigured) {
      const response = await api.post('/mascot/dismiss-reward');
      validateMascotResponse(response);
      const updatedUser = await persistUserUpdate((currentUser) => ({
        ...currentUser,
        mascot: response.mascot,
      }));
      setUser(updatedUser);
      return updatedUser;
    }
    const updatedUser = await persistUserUpdate((currentUser) => ({
      ...currentUser,
      mascot: { ...currentUser.mascot, newlyUnlockedAccessoryIds: [] },
    }));
    setUser(updatedUser);
    return updatedUser;
  }, [persistUserUpdate]);

  const registerUser = async (credentials) => {
    const registeredUser = await register(credentials);
    setUser(registeredUser);
    return registeredUser;
  };

  const loginUser = async (credentials) => {
    const loggedUser = await login(credentials);
    setUser(loggedUser);
    return loggedUser;
  };

  const editProfile = async (changes) => {
    if (isRemoteApiConfigured) {
      const response = await api.put('/auth/profile', {
        ...changes,
        dailyGoalMinutes: changes.dailyGoal ?? changes.dailyGoalMinutes,
      });
      validateProfileUpdateResponse(response);
      const updatedUser = await cacheRemoteUser(response.user);
      setUser(updatedUser);
      return updatedUser;
    }
    const updatedUser = await persistUserUpdate((currentUser) => updateProfile(currentUser, changes));
    setUser(updatedUser);
    return updatedUser;
  };

  const resetUserProgress = async () => {
    if (isRemoteApiConfigured) {
      const response = await api.post('/progress/reset');
      const updatedUser = await cacheRemoteUser(response.user);
      setUser(updatedUser);
      return updatedUser;
    }
    const updatedUser = await persistUserUpdate(resetProgress);
    setUser(updatedUser);
    return updatedUser;
  };

  const logoutUser = async () => {
    await logout();
    setUser(null);
  };

  const deleteUserAccount = async (password) => {
    await deleteAccount(password);
    setUser(null);
  };

  const value = useMemo(() => ({
    user,
    isLoading,
    saveLessonProgress,
    saveWordAttempt,
    saveLearningProgress,
    saveMascotAccessory,
    dismissMascotRewardNotice,
    completeActivity,
    registerUser,
    loginUser,
    editProfile,
    resetUserProgress,
    logoutUser,
    deleteUserAccount,
    exportAccountData,
    refreshSession,
    sessionError,
  }), [user, isLoading, sessionError, refreshSession, saveLessonProgress, saveWordAttempt, saveLearningProgress, saveMascotAccessory, dismissMascotRewardNotice]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);

  if (!context) {
    throw new Error('useApp debe utilizarse dentro de AppProvider');
  }

  return context;
}
