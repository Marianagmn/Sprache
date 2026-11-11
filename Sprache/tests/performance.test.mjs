import assert from 'node:assert/strict';
import test from 'node:test';
import { activities } from '../data/Activities.js';
import { getExperience, getWeeklyChallenges, getAchievements } from '../services/achievementService.js';
import { filterActivitiesByLevelAndCategory, groupActivitiesByCategory } from '../services/activityService.js';
import { getHomePracticeState } from '../services/homeService.js';
import { deriveProgress, getWeeklyActivity, getWeeklyTrend, recordActivity } from '../services/progressService.js';

/**
 * Presupuestos de rendimiento de la lógica que se ejecuta en cada pantalla (RNF-005–007, H-19).
 * Volumen de referencia: 3 años practicando dos veces al día (2.200 sesiones) y 600 palabras.
 * Los límites son holgados (un móvil de gama baja es ~10× más lento que el equipo de CI) y se
 * miden como mediana de varias repeticiones para no depender de un pico puntual.
 */
const SESSIONS = 2200;
const now = new Date(2026, 9, 15, 12);
const sessions = Array.from({ length: SESSIONS }, (_, index) => ({
  id: `s${index}`,
  activityId: activities[index % activities.length].id,
  completedAt: new Date(now.getTime() - Math.floor(index / 2) * 86400000 - (index % 2) * 3600000).toISOString(),
  durationSeconds: 300 + (index % 7) * 60,
  dailyGoalMinutes: 10,
  correctAnswers: index % 4,
  totalQuestions: 3,
  learnedWords: [{ term: `Wort${index % 600}`, translation: 'palabra' }],
  wordResults: [],
}));
const wordProgress = Object.fromEntries(Array.from({ length: 600 }, (_, index) => [`wort${index}`, {
  term: `Wort${index}`, correctAnswers: index % 5, mistakes: index % 3, nextReviewAt: new Date(now.getTime() + (index - 300) * 3600000).toISOString(),
}]));
const user = { name: 'Carga', dailyGoal: 10, sessions, wordProgress, failedWords: {}, preferences: {}, mascot: {} };

function medianMs(run, repetitions = 9) {
  const times = Array.from({ length: repetitions }, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  }).sort((first, second) => first - second);
  return times[Math.floor(times.length / 2)];
}

const budgets = [
  ['Inicio: elegir la práctica recomendada', 40, () => getHomePracticeState(user)],
  ['Estadísticas derivadas del historial', 25, () => deriveProgress(user, now)],
  ['Progreso: XP, insignias y retos', 40, () => { getExperience(sessions); getAchievements(sessions); getWeeklyChallenges(sessions, now, user); }],
  ['Progreso: semana actual y tendencia', 25, () => { getWeeklyActivity(sessions, now); getWeeklyTrend(sessions, now); }],
  ['Actividades: filtrar y agrupar el catálogo completo', 10, () => groupActivitiesByCategory(filterActivitiesByLevelAndCategory(activities, 'Todos', 'Todos'), new Set(sessions.map((item) => item.activityId)))],
  ['Guardar una práctica nueva', 60, () => recordActivity(user, { activityId: 'vocabulary', completedAt: now.toISOString(), durationSeconds: 120, correctAnswers: 3, totalQuestions: 3 }, now)],
];

budgets.forEach(([name, budgetMs, run]) => {
  test(`rendimiento con ${SESSIONS} sesiones — ${name} en menos de ${budgetMs} ms`, () => {
    run(); // calentamiento
    const elapsed = medianMs(run);
    assert.ok(elapsed < budgetMs, `${name}: ${elapsed.toFixed(1)} ms (límite ${budgetMs} ms)`);
  });
});

test('el usuario de referencia cabe holgadamente en el límite de almacenamiento', () => {
  const bytes = Buffer.byteLength(JSON.stringify(user));
  // AsyncStorage en Android admite ~6 MB en total y 2 MB por entrada; Firestore guarda las sesiones aparte.
  assert.ok(bytes < 1.5 * 1024 * 1024, `El usuario ocupa ${(bytes / 1024).toFixed(0)} KB`);
});
