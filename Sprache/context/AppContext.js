import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { login, logout, register, restoreSession, updateStoredUser } from '../services/authService';
import { updateProfile } from '../services/profileService';
import { recordActivity, resetProgress } from '../services/progressService';
import { updateFailedWords } from '../services/lessonProgressService';
import { updateLearningProgress } from '../services/learningProgressService';
import { selectMascotAccessory } from '../services/mascotRewardsService';
import { api, isRemoteApiConfigured } from '../services/apiService';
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

  useEffect(() => {
    let isMounted = true;

    restoreSession()
      .then((restoredUser) => {
        if (isMounted) {
          setUser(restoredUser);
        }
      })
      .catch((error) => {
        console.error('No se pudo restaurar la sesión del usuario.', error);
        // Diferenciar error de red (sin conexión) de token inválido (401)
        if (isMounted) {
          if (error.status === 401 || error.message?.includes('401')) {
            // Token inválido - limpiar sesión
            setUser(null);
          } else if (error.name === 'TypeError' || error.message?.includes('fetch') || error.message?.includes('network')) {
            // Error de red - mantener token para reintento automático, pero no mostrar usuario
            setUser(null);
          } else {
            // Otro error - limpiar sesión por seguridad
            setUser(null);
          }
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const completeActivity = async (session) => {
    if (isRemoteApiConfigured) {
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

  const saveLessonProgress = useCallback(async (progress) => {
    const updatedUser = await persistUserUpdate((currentUser) => ({
      ...currentUser,
      activeLessonProgress: progress,
    }));
    setUser(updatedUser);
    return updatedUser;
  }, [persistUserUpdate]);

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
  }), [user, isLoading, saveLessonProgress, saveWordAttempt, saveLearningProgress, saveMascotAccessory, dismissMascotRewardNotice]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);

  if (!context) {
    throw new Error('useApp debe utilizarse dentro de AppProvider');
  }

  return context;
}
