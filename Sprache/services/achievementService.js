import { getWeeklyActivity } from './progressService.js';
import { longestRun, sessionDateKey } from './dateUtils.js';

/**
 * Reglas de experiencia. Deben coincidir con backend-to-ktor/.../Gamification.kt, que es la
 * fuente de verdad en modo remoto (el XP ganado y los avisos llegan calculados del servidor).
 */
export const XP_RULES = {
  perSession: 20,
  perCorrectAnswer: 10,
  maxMinutesPerSession: 20,
  perLevel: 100,
};

const REVIEW_ACTIVITY_IDS = new Set(['spaced-review', 'failed-words-review']);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function validSessions(sessions) {
  return (Array.isArray(sessions) ? sessions : []).filter((session) => (
    session && Number.isFinite(new Date(session.completedAt).getTime())
  ));
}

function getLongestStreak(sessions) {
  return longestRun(validSessions(sessions).map(sessionDateKey));
}

export function getAchievements(sessions = []) {
  const valid = validSessions(sessions);
  const uniqueWords = new Set();
  let hasPerfectSession = false;
  const practicedSeconds = valid.reduce((total, session) => (
    total + (Number.isFinite(session.durationSeconds) ? Math.max(0, session.durationSeconds) : 0)
  ), 0);
  valid.forEach((session) => {
    (session.learnedWords || []).forEach((word) => {
      const term = typeof word === 'string' ? word : word?.term;
      if (typeof term === 'string' && term.trim()) uniqueWords.add(term.trim().toLocaleLowerCase());
    });
    hasPerfectSession ||= session.totalQuestions > 0 && session.correctAnswers === session.totalQuestions;
  });

  const checks = [
    { id: 'first-session', title: 'Primer paso', description: 'Completaste tu primera práctica.', earned: valid.length >= 1, icon: 'flag' },
    { id: 'ten-sessions', title: 'Constancia', description: 'Completaste 10 prácticas.', earned: valid.length >= 10, icon: 'ribbon' },
    { id: 'practice-hour', title: 'Tiempo bien invertido', description: 'Acumulaste 60 minutos de práctica real.', earned: practicedSeconds >= 3600, icon: 'time' },
    { id: 'ten-words', title: 'Colección de palabras', description: 'Acertaste al menos 10 palabras distintas.', earned: uniqueWords.size >= 10, icon: 'book' },
    { id: 'perfect-session', title: 'Todo correcto', description: 'Lograste una práctica perfecta.', earned: hasPerfectSession, icon: 'star' },
    { id: 'three-day-streak', title: 'Tres días de práctica', description: 'Practicaste tres días seguidos.', earned: getLongestStreak(valid) >= 3, icon: 'flame' },
  ];

  return checks.map((badge) => ({ ...badge, earned: Boolean(badge.earned) }));
}

export function getSessionExperience(session) {
  const correctAnswers = Number.isFinite(session?.correctAnswers) ? Math.max(0, session.correctAnswers) : 0;
  const minutes = Math.min(
    XP_RULES.maxMinutesPerSession,
    Math.floor(Math.max(0, session?.durationSeconds || 0) / 60),
  );
  return XP_RULES.perSession + correctAnswers * XP_RULES.perCorrectAnswer + minutes;
}

export function getExperience(sessions = []) {
  const valid = validSessions(sessions);
  const correctAnswers = valid.reduce((total, session) => (
    total + (Number.isFinite(session.correctAnswers) ? Math.max(0, session.correctAnswers) : 0)
  ), 0);
  const practicedMinutes = valid.reduce((total, session) => (
    total + Math.min(XP_RULES.maxMinutesPerSession, Math.floor(Math.max(0, session.durationSeconds || 0) / 60))
  ), 0);
  const xp = valid.reduce((total, session) => total + getSessionExperience(session), 0);
  return {
    xp,
    correctAnswers,
    completedSessions: valid.length,
    practicedMinutes,
    nextLevelXp: XP_RULES.perLevel,
    level: Math.floor(xp / XP_RULES.perLevel) + 1,
    progressToNextLevel: xp % XP_RULES.perLevel,
  };
}

/**
 * Retos de la semana, personalizados con reglas simples y explicables (deben coincidir con
 * `weeklyChallenges` en backend-to-ktor/.../Gamification.kt):
 * - días y prácticas: un paso más que la semana anterior, entre 3 y 5 días y entre 3 y 7 prácticas;
 * - tiempo: 1,5 veces la meta diaria, entre 15 y 90 minutos;
 * - repaso: solo aparece si hay palabras por reforzar (o ya se repasó esta semana).
 * Los objetivos dependen de la semana anterior y del perfil, así que no cambian durante la semana.
 */
export function getWeeklyChallenges(sessions = [], now = new Date(), profile = {}) {
  const valid = validSessions(sessions);
  const week = getWeeklyActivity(valid, now);
  const previousWeekDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7, 12);
  const previousWeek = getWeeklyActivity(valid, previousWeekDay);
  const weekDates = new Set(week.map((day) => day.date));
  let completedSessions = 0;
  let practicedSeconds = 0;
  let reviewsDone = 0;
  const learnedTerms = new Set();

  valid.forEach((session) => {
    if (!weekDates.has(sessionDateKey(session))) return;

    completedSessions += 1;
    if (REVIEW_ACTIVITY_IDS.has(session.activityId)) reviewsDone += 1;
    practicedSeconds += Number.isFinite(session.durationSeconds) ? Math.max(0, session.durationSeconds) : 0;
    (session.learnedWords || []).forEach((word) => {
      const term = typeof word === 'string' ? word : word?.term;
      if (typeof term === 'string' && term.trim()) learnedTerms.add(term.trim().toLocaleLowerCase());
    });
  });

  const dailyGoal = clamp(Number.isFinite(profile?.dailyGoal) ? profile.dailyGoal : (profile?.dailyGoalMinutes ?? 10), 1, 240);
  const daysTarget = clamp(previousWeek.filter((day) => day.sessions > 0).length + 1, 3, 5);
  const sessionsTarget = clamp(previousWeek.reduce((total, day) => total + day.sessions, 0) + 1, 3, 7);
  const minutesTarget = clamp(Math.floor((dailyGoal * 3 + 1) / 2), 15, 90);
  const hasWordsToReview = Object.keys(profile?.failedWords || {}).length > 0;

  const challenges = [
    { id: 'practice-days', title: 'Ritmo propio', description: `Practica en ${daysTarget} días distintos`, target: daysTarget, value: week.filter((day) => day.sessions > 0).length },
    { id: 'completed-sessions', title: 'Pequeños pasos', description: `Completa ${sessionsTarget} prácticas`, target: sessionsTarget, value: completedSessions },
    { id: 'practice-time', title: 'Tiempo para ti', description: `Dedica ${minutesTarget} minutos a practicar`, target: minutesTarget, value: Math.floor(practicedSeconds / 60) },
    { id: 'new-words', title: 'Nuevas palabras', description: 'Aprende 5 palabras distintas', target: 5, value: learnedTerms.size },
  ];
  if (hasWordsToReview || reviewsDone > 0) {
    challenges.push({ id: 'review-words', title: 'Segunda oportunidad', description: 'Haz un repaso de tus palabras', target: 1, value: reviewsDone });
  }

  return challenges.map(({ value, ...challenge }) => ({
    ...challenge,
    progress: Math.min(value, challenge.target),
    completed: value >= challenge.target,
  }));
}

export function getNewlyUnlockedAchievements(previousSessions = [], currentSessions = [], now = new Date(), profile = {}) {
  const previousBadges = new Set(
    getAchievements(previousSessions).filter((badge) => badge.earned).map((badge) => badge.id),
  );
  const newBadges = getAchievements(currentSessions)
    .filter((badge) => badge.earned && !previousBadges.has(badge.id))
    .map((badge) => ({
      id: `badge-${badge.id}`,
      title: `¡Nueva insignia: ${badge.title}!`,
      message: badge.description,
      icon: badge.icon,
    }));

  const previousChallenges = new Set(
    getWeeklyChallenges(previousSessions, now, profile).filter((challenge) => challenge.completed).map((challenge) => challenge.id),
  );
  const newChallenges = getWeeklyChallenges(currentSessions, now, profile)
    .filter((challenge) => challenge.completed && !previousChallenges.has(challenge.id))
    .map((challenge) => ({
      id: `challenge-${challenge.id}`,
      title: `¡Reto completado: ${challenge.title}!`,
      message: 'Tu constancia también merece celebrarse.',
      icon: 'sparkles',
    }));

  return [...newBadges, ...newChallenges];
}