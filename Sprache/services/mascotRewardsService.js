import { longestRun, sessionDateKey } from './dateUtils.js';

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Orden en el que se muestran las categorías de accesorios, de arriba abajo del osito. */
export const MASCOT_SLOTS = [
  { id: 'head', label: 'Cabeza' },
  { id: 'eyes', label: 'Gafas' },
  { id: 'neck', label: 'Cuello' },
  { id: 'shirt', label: 'Ropa' },
  { id: 'back', label: 'Espalda' },
  { id: 'charm', label: 'Detalles' },
];

/**
 * Catálogo de accesorios, ordenado por la racha que los desbloquea.
 * Debe coincidir con accessoryCatalog en backend-to-ktor/.../Gamification.kt.
 */
export const MASCOT_ACCESSORIES = [
  { id: 'scarf', slot: 'neck', label: 'Pañuelo', emoji: '🧣', streakDays: 1 },
  { id: 'glasses', slot: 'eyes', label: 'Gafas', emoji: '👓', streakDays: 3 },
  { id: 'bowtie', slot: 'neck', label: 'Pajarita', emoji: '🎀', streakDays: 5 },
  { id: 'cap', slot: 'head', label: 'Gorra', emoji: '🧢', streakDays: 7 },
  { id: 'sunglasses', slot: 'eyes', label: 'Gafas de sol', emoji: '🕶️', streakDays: 10 },
  { id: 'shirt', slot: 'shirt', label: 'Camiseta', emoji: '👕', streakDays: 14 },
  { id: 'backpack', slot: 'back', label: 'Mochila', emoji: '🎒', streakDays: 30 },
  { id: 'crown', slot: 'head', label: 'Corona', emoji: '👑', streakDays: 45 },
  { id: 'star', slot: 'charm', label: 'Estrella', emoji: '⭐', streakDays: 60 },
];

function longestStreak(sessions) {
  return longestRun(sessions.map(sessionDateKey));
}

/** Próximo accesorio por conseguir y cuánto falta, para mostrar una meta cercana y concreta. */
export function getNextMascotReward(mascot = {}, longestStreakDays = 0) {
  const unlocked = new Set(mascot.unlockedAccessoryIds || []);
  const next = MASCOT_ACCESSORIES.find((item) => !unlocked.has(item.id));
  if (!next) return null;
  const best = Number.isFinite(longestStreakDays) ? Math.max(0, longestStreakDays) : 0;
  return {
    accessory: next,
    daysRemaining: Math.max(1, next.streakDays - best),
    progress: Math.min(1, best / next.streakDays),
  };
}

/**
 * Estado de ánimo del osito según la práctica de hoy. Nunca castiga: si no hay racha,
 * el osito descansa y espera.
 */
export function getMascotMood(user = {}) {
  const goalSeconds = (Number.isFinite(user.dailyGoal) ? user.dailyGoal : 10) * 60;
  const todaySeconds = Number.isFinite(user.todaySeconds) ? user.todaySeconds : 0;
  const streak = Number.isFinite(user.streak) ? user.streak : 0;
  const practicedToday = todaySeconds > 0
    || (Array.isArray(user.sessions) && user.sessions.some((session) => sessionDateKey(session) === sessionDateKey({ completedAt: new Date() })));

  if (practicedToday && todaySeconds >= goalSeconds) {
    return { mood: 'celebrating', title: '¡Meta cumplida!', message: 'Hoy lo diste todo. Descansa o sigue si te apetece.' };
  }
  if (practicedToday) {
    const remainingMinutes = Math.max(1, Math.ceil((goalSeconds - todaySeconds) / 60));
    return { mood: 'happy', title: '¡Buen comienzo!', message: `Te ${remainingMinutes === 1 ? 'queda 1 minuto' : `quedan ${remainingMinutes} minutos`} para tu meta de hoy.` };
  }
  if (streak > 0) {
    return { mood: 'ready', title: `Racha de ${streak} ${streak === 1 ? 'día' : 'días'}`, message: 'Una práctica corta hoy la mantiene viva.' };
  }
  return { mood: 'sleepy', title: 'Te estaba esperando', message: 'Empieza con algo corto; cada paso cuenta.' };
}

export function getMascotProgress(user, sessions = user.sessions || []) {
  const previousMascot = user.mascot || {};
  const previouslyUnlocked = Array.isArray(previousMascot.unlockedAccessoryIds)
    ? previousMascot.unlockedAccessoryIds.filter((id) => MASCOT_ACCESSORIES.some((item) => item.id === id))
    : [];
  const dates = new Set([
    ...(Array.isArray(user.learningDayKeys) ? user.learningDayKeys : []),
    ...sessions.map(sessionDateKey),
  ].filter((key) => typeof key === 'string' && DATE_KEY_PATTERN.test(key)));
  const historicalLongestStreak = Math.max(
    Number.isFinite(user.longestStreak) ? user.longestStreak : 0,
    longestStreak(sessions),
  );
  const unlockedAccessoryIds = [...new Set([
    ...previouslyUnlocked,
    ...MASCOT_ACCESSORIES
      .filter((item) => historicalLongestStreak >= item.streakDays)
      .map((item) => item.id),
  ])];
  const unlockedSet = new Set(unlockedAccessoryIds);
  const newlyUnlockedAccessoryIds = MASCOT_ACCESSORIES
    .filter((item) => unlockedSet.has(item.id) && !previouslyUnlocked.includes(item.id))
    .map((item) => item.id);

  return {
    totalLearningDays: Math.max(
      Number.isFinite(user.totalLearningDays) ? user.totalLearningDays : 0,
      dates.size,
    ),
    learningDayKeys: [...dates].sort(),
    longestStreak: historicalLongestStreak,
    mascot: {
      unlockedAccessoryIds,
      selectedAccessories: previousMascot.selectedAccessories || {},
      newlyUnlockedAccessoryIds: [...new Set([
        ...(Array.isArray(previousMascot.newlyUnlockedAccessoryIds)
          ? previousMascot.newlyUnlockedAccessoryIds
          : []),
        ...newlyUnlockedAccessoryIds,
      ])].filter((id) => unlockedSet.has(id)),
    },
  };
}

export function selectMascotAccessory(mascot = {}, slot, accessoryId) {
  if (!MASCOT_SLOTS.some((item) => item.id === slot)) {
    throw new Error('La categoría de accesorio no es válida.');
  }

  if (accessoryId !== null) {
    const accessory = MASCOT_ACCESSORIES.find((item) => item.id === accessoryId);
    if (!accessory || accessory.slot !== slot) {
      throw new Error('El accesorio no corresponde a esta categoría.');
    }
    if (!(mascot.unlockedAccessoryIds || []).includes(accessoryId)) {
      throw new Error('Desbloquea este accesorio antes de seleccionarlo.');
    }
  }

  return {
    ...mascot,
    selectedAccessories: {
      ...(mascot.selectedAccessories || {}),
      [slot]: accessoryId,
    },
  };
}
