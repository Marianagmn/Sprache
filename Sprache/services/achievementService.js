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

const WEEKLY_CHALLENGES = [
  { id: 'practice-days', title: 'Ritmo propio', description: 'Practica en 3 días distintos', target: 3 },
  { id: 'completed-sessions', title: 'Pequeños pasos', description: 'Completa 3 prácticas', target: 3 },
  { id: 'practice-time', title: 'Tiempo para ti', description: 'Dedica 15 minutos a practicar', target: 15 },
  { id: 'new-words', title: 'Nuevas palabras', description: 'Aprende 5 palabras distintas', target: 5 },
];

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

export function getWeeklyChallenges(sessions = [], now = new Date()) {
  const valid = validSessions(sessions);
  const week = getWeeklyActivity(valid, now);
  const activeDays = week.filter((day) => day.sessions > 0).length;
  const weekDates = new Set(week.map((day) => day.date));
  let completedSessions = 0;
  let practicedSeconds = 0;
  const learnedTerms = new Set();

  valid.forEach((session) => {
    if (!weekDates.has(sessionDateKey(session))) return;

    completedSessions += 1;
    practicedSeconds += Number.isFinite(session.durationSeconds) ? Math.max(0, session.durationSeconds) : 0;
    (session.learnedWords || []).forEach((word) => {
      const term = typeof word === 'string' ? word : word?.term;
      if (typeof term === 'string' && term.trim()) learnedTerms.add(term.trim().toLocaleLowerCase());
    });
  });

  const values = {
    'practice-days': activeDays,
    'completed-sessions': completedSessions,
    'practice-time': Math.floor(practicedSeconds / 60),
    'new-words': learnedTerms.size,
  };

  return WEEKLY_CHALLENGES.map((challenge) => ({
    ...challenge,
    progress: Math.min(values[challenge.id], challenge.target),
    completed: values[challenge.id] >= challenge.target,
  }));
}

export function getNewlyUnlockedAchievements(previousSessions = [], currentSessions = [], now = new Date()) {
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
    getWeeklyChallenges(previousSessions, now).filter((challenge) => challenge.completed).map((challenge) => challenge.id),
  );
  const newChallenges = getWeeklyChallenges(currentSessions, now)
    .filter((challenge) => challenge.completed && !previousChallenges.has(challenge.id))
    .map((challenge) => ({
      id: `challenge-${challenge.id}`,
      title: `¡Reto completado: ${challenge.title}!`,
      message: 'Tu constancia también merece celebrarse.',
      icon: 'sparkles',
    }));

  return [...newBadges, ...newChallenges];
}