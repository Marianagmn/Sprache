import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { activities } from '../data/Activities.js';
import { lessons } from '../data/lessons.js';
import {
  ACTIVITY_CATEGORIES,
  getActivityMinutes,
  getCategoryCounts,
  getRecommendedActivity,
  groupActivitiesByCategory,
} from '../services/activityService.js';
import { getHomePracticeState, getSessionMinutes, SESSION_TIME_OPTIONS } from '../services/homeService.js';
import { getExperience, getSessionExperience, XP_RULES } from '../services/achievementService.js';
import {
  getMascotMood,
  getNextMascotReward,
  MASCOT_ACCESSORIES,
  MASCOT_SLOTS,
  selectMascotAccessory,
} from '../services/mascotRewardsService.js';
import { evaluatePlacement, PLACEMENT_QUESTIONS } from '../services/placementAssessmentService.js';
import { getLearningPath, LEARNING_LEVELS } from '../services/learningPathService.js';
import { localDateKey, longestRun } from '../services/dateUtils.js';
import { getWeeklyTrend } from '../services/progressService.js';
import { pickGermanVoice } from '../services/voiceSelection.js';
import { updateProfile } from '../services/profileService.js';
import { calculateNextReview } from '../services/spacedRepetitionService.js';

const backendSource = (file) => readFileSync(
  new URL(`../../backend-to-ktor/src/main/kotlin/com/sprache/${file}`, import.meta.url),
  'utf8',
);
const emptyUser = { sessions: [], wordProgress: {}, failedWords: {}, preferences: {} };

test('la recomendación respeta el tiempo disponible y el nivel del usuario (RF-128, RF-129–133)', () => {
  const fiveMinutes = getRecommendedActivity([], 5, { levelCode: 'A1' });
  assert.equal(fiveMinutes.levelCode, 'A1');
  assert.ok(getActivityMinutes(fiveMinutes) <= 5);
  assert.equal(fiveMinutes.fitsAvailableTime, true);

  // En B2 la práctica más corta dura más de 5 minutos: se ofrece la más corta y se avisa.
  const shortestB2 = Math.min(...activities.filter((item) => item.levelCode === 'B2').map(getActivityMinutes));
  assert.ok(shortestB2 > 5);
  const noFit = getRecommendedActivity([], 5, { levelCode: 'B2' });
  assert.equal(noFit.levelCode, 'B2');
  assert.equal(getActivityMinutes(noFit), shortestB2);
  assert.equal(noFit.fitsAvailableTime, false);

  // Sin límite se conserva el comportamiento anterior.
  assert.equal(getRecommendedActivity([]).fitsAvailableTime, undefined);
});

test('Inicio cambia la práctica sugerida al elegir un tiempo por sesión', () => {
  const unlimited = getHomePracticeState(emptyUser);
  assert.equal(unlimited.kind, 'learning-path');
  const pathMinutes = getActivityMinutes({ time: unlimited.time });

  const enoughTime = getHomePracticeState({ ...emptyUser, preferences: { sessionMinutes: pathMinutes } });
  assert.equal(enoughTime.kind, 'learning-path');
  assert.equal(enoughTime.activityId, unlimited.activityId);

  const b2Placement = { recommendedLevel: 'B2' };
  const short = getHomePracticeState({ ...emptyUser, placementAssessment: b2Placement, preferences: { sessionMinutes: 5 } });
  assert.equal(short.kind, 'time-fit');
  assert.equal(short.fitsAvailableTime, false);
  assert.match(short.description, /más corta de tu nivel/);
  assert.ok(short.lesson?.questions.length > 0);

  assert.equal(getSessionMinutes({ preferences: { sessionMinutes: 10 } }), 10);
  assert.equal(getSessionMinutes({ preferences: { sessionMinutes: null } }), null);
  assert.equal(getSessionMinutes({}), null);
  assert.deepEqual(SESSION_TIME_OPTIONS.map((option) => option.value), [5, 10, 15, null]);
});

test('guardar una preferencia no borra las demás', () => {
  const user = { name: 'Ana', preferences: { hapticsEnabled: true, sessionMinutes: 10 } };
  const updated = updateProfile(user, { preferences: { sessionMinutes: null } });
  assert.deepEqual(updated.preferences, { hapticsEnabled: true, sessionMinutes: null });
  assert.equal(updated.name, 'Ana');
});

test('las categorías siguen un orden pedagógico y lo pendiente va primero', () => {
  const a1 = activities.filter((item) => item.levelCode === 'A1');
  const groups = groupActivitiesByCategory(a1);
  const order = ACTIVITY_CATEGORIES.map((category) => category.value);
  assert.deepEqual(groups.map((group) => group.value), order.filter((value) => a1.some((item) => item.category === value)));
  assert.equal(groups.reduce((total, group) => total + group.activities.length, 0), a1.length);

  const vocabulary = groups.find((group) => group.value === 'Vocabulario');
  // Primero las lecciones de la ruta, en su orden; el resto, de menor a mayor duración.
  const pathIds = LEARNING_LEVELS[0].activityIds.filter((id) => vocabulary.activities.some((item) => item.id === id));
  assert.deepEqual(vocabulary.activities.slice(0, pathIds.length).map((item) => item.id), pathIds);
  const minutes = vocabulary.activities.slice(pathIds.length).map(getActivityMinutes);
  assert.deepEqual(minutes, [...minutes].sort((left, right) => left - right));

  const firstId = vocabulary.activities[0].id;
  const withCompleted = groupActivitiesByCategory(a1, new Set([firstId])).find((group) => group.value === 'Vocabulario');
  assert.equal(withCompleted.completedCount, 1);
  assert.equal(withCompleted.activities.at(-1).id, firstId);

  const counts = getCategoryCounts(activities, 'A1');
  assert.equal(counts.Vocabulario, a1.filter((item) => item.category === 'Vocabulario').length);
  assert.equal(Object.values(getCategoryCounts(activities)).reduce((a, b) => a + b, 0), activities.length);
  // Todas las categorías del catálogo tienen un lugar definido en el orden.
  assert.deepEqual([...new Set(activities.map((item) => item.category))].filter((value) => !order.includes(value)), []);
});

test('el XP usa la misma regla que el backend, incluido el tope de 20 minutos (H-09)', () => {
  assert.equal(getSessionExperience({ correctAnswers: 3, durationSeconds: 93 }), 51);
  assert.equal(getSessionExperience({ correctAnswers: 3, durationSeconds: 1500 }), 70);
  const experience = getExperience([
    { completedAt: '2026-10-12T12:00:00.000Z', correctAnswers: 3, durationSeconds: 1500 },
    { completedAt: '2026-10-12T13:00:00.000Z', correctAnswers: 3, durationSeconds: 60 },
  ]);
  assert.equal(experience.xp, 121);
  assert.equal(experience.level, 2);
  assert.equal(experience.progressToNextLevel, 21);

  const kotlin = backendSource('Gamification.kt');
  assert.match(kotlin, new RegExp(`XP_PER_SESSION = ${XP_RULES.perSession}\\b`));
  assert.match(kotlin, new RegExp(`XP_PER_CORRECT_ANSWER = ${XP_RULES.perCorrectAnswer}\\b`));
  assert.match(kotlin, new RegExp(`XP_MAX_MINUTES_PER_SESSION = ${XP_RULES.maxMinutesPerSession}\\b`));
  assert.match(kotlin, new RegExp(`XP_PER_LEVEL = ${XP_RULES.perLevel}\\b`));
});

test('el catálogo de accesorios coincide con el del backend', () => {
  const kotlin = backendSource('Gamification.kt');
  const backendCatalog = [...kotlin.matchAll(/accessory\("([\w-]+)", "(\w+)", "([^"]+)", "[^"]+", (\d+)\)/g)]
    .map(([, id, slot, label, days]) => ({ id, slot, label, streakDays: Number(days) }));
  assert.deepEqual(
    backendCatalog,
    MASCOT_ACCESSORIES.map(({ id, slot, label, streakDays }) => ({ id, slot, label, streakDays })),
  );
  const slotIds = MASCOT_SLOTS.map((slot) => slot.id);
  assert.ok(MASCOT_ACCESSORIES.every((item) => slotIds.includes(item.slot)));
  assert.ok(slotIds.every((slot) => MASCOT_ACCESSORIES.some((item) => item.slot === slot)));
  const days = MASCOT_ACCESSORIES.map((item) => item.streakDays);
  assert.deepEqual(days, [...days].sort((left, right) => left - right));
  assert.throws(() => selectMascotAccessory({ unlockedAccessoryIds: ['scarf'] }, 'head', 'scarf'));
  assert.equal(selectMascotAccessory({ unlockedAccessoryIds: ['bowtie'] }, 'neck', 'bowtie').selectedAccessories.neck, 'bowtie');
});

test('la mascota anuncia el próximo accesorio y cambia de ánimo sin castigar', () => {
  assert.equal(getNextMascotReward({}, 0).accessory.id, 'scarf');
  const next = getNextMascotReward({ unlockedAccessoryIds: ['scarf', 'glasses'] }, 3);
  assert.equal(next.accessory.id, 'bowtie');
  assert.equal(next.daysRemaining, 2);
  assert.equal(next.progress, 3 / 5);
  assert.equal(getNextMascotReward({ unlockedAccessoryIds: MASCOT_ACCESSORIES.map((item) => item.id) }, 60), null);

  assert.equal(getMascotMood({ dailyGoal: 10, todaySeconds: 0, streak: 0 }).mood, 'sleepy');
  assert.equal(getMascotMood({ dailyGoal: 10, todaySeconds: 0, streak: 4 }).mood, 'ready');
  const happy = getMascotMood({ dailyGoal: 10, todaySeconds: 240, streak: 4 });
  assert.equal(happy.mood, 'happy');
  assert.match(happy.message, /quedan 6 minutos/);
  assert.equal(getMascotMood({ dailyGoal: 10, todaySeconds: 600, streak: 4 }).mood, 'celebrating');
});

test('la evaluación inicial coincide con la del backend y la ruta se recalcula (RF-118–123)', () => {
  const kotlin = backendSource('Routes.kt');
  PLACEMENT_QUESTIONS.forEach((question) => {
    assert.ok(kotlin.includes(`"${question.id}"`), `El backend debe conocer ${question.id}`);
    assert.ok(kotlin.includes(`"${question.answer}"`), `El backend debe evaluar ${question.answer}`);
  });
  assert.equal(evaluatePlacement(['Casa', 'Der', 'x']).recommendedLevel, 'A2');
  assert.equal(evaluatePlacement(['Casa', 'x', 'x']).recommendedLevel, 'A1');

  // Sin evaluación: se empieza por la primera lección de A1.
  const fresh = getLearningPath([], null);
  assert.equal(fresh.recommendedLevel, 'A1');
  assert.equal(fresh.nextLesson.id, LEARNING_LEVELS[0].activityIds[0]);
  assert.equal(fresh.levels[1].status, 'locked');

  // Con evaluación A2: A1 queda como repaso y la ruta sigue en A2.
  const placed = getLearningPath([], { recommendedLevel: 'A2' });
  assert.equal(placed.levels[0].status, 'review');
  assert.equal(placed.nextLesson.levelCode, 'A2');

  // Con historial: completar todo A1 desbloquea A2 y la siguiente lección cambia.
  const a1Sessions = LEARNING_LEVELS[0].activityIds.map((activityId) => ({ activityId }));
  const progressed = getLearningPath(a1Sessions, null);
  assert.equal(progressed.levels[0].status, 'completed');
  assert.equal(progressed.levels[1].status, 'available');
  assert.equal(progressed.nextLesson.id, LEARNING_LEVELS[1].activityIds[0]);

  // Cambio de nivel: el mismo historial con otra evaluación recalcula la ruta al instante.
  assert.equal(getLearningPath(a1Sessions, { recommendedLevel: 'B1' }).nextLesson.levelCode, 'B1');
  // Todas las lecciones de la ruta existen en el catálogo.
  const ids = new Set(activities.map((item) => item.id));
  LEARNING_LEVELS.forEach((level) => level.activityIds.forEach((id) => assert.ok(ids.has(id), `Falta ${id}`)));
});

test('cada pregunta de escucha tiene audio y una clave que está entre sus opciones (RF-082)', () => {
  const listeningQuestions = lessons.flatMap((lesson) => (
    lesson.questions.filter((question) => question.type === 'listening').map((question) => ({ lesson, question }))
  ));
  assert.ok(listeningQuestions.length > 0);
  listeningQuestions.forEach(({ lesson, question }) => {
    const where = `${lesson.id}/${question.id}`;
    const audioText = question.audioText || question.text || question.transcript || question.word;
    assert.ok(typeof audioText === 'string' && audioText.trim(), `${where} no tiene texto para el audio`);
    assert.ok(Array.isArray(question.questions) && question.questions.length > 0, `${where} no tiene preguntas`);
    question.questions.forEach((sub, index) => {
      assert.ok(Array.isArray(sub.options) && sub.options.length >= 2, `${where}#${index} necesita opciones`);
      assert.ok(sub.options.includes(sub.correctAnswer), `${where}#${index}: la clave no está entre las opciones`);
      assert.equal(new Set(sub.options).size, sub.options.length, `${where}#${index}: opciones repetidas`);
    });
  });
});

test('los días se cuentan en hora local y las rachas no se rompen al cambiar de mes', () => {
  assert.equal(localDateKey(new Date(2026, 0, 31, 23, 59)), '2026-01-31');
  assert.equal(localDateKey('no es una fecha'), null);
  assert.equal(longestRun(['2026-01-30', '2026-01-31', '2026-02-01', '2026-02-03']), 3);
  // Cambio de hora (último domingo de marzo en Europa): sigue siendo un día consecutivo.
  assert.equal(longestRun(['2026-03-28', '2026-03-29', '2026-03-30']), 3);
  assert.equal(longestRun([]), 0);
});

test('se elige la voz alemana disponible y se distingue cuando no hay ninguna (RF-078–081)', () => {
  assert.equal(pickGermanVoice([{ identifier: 'es', language: 'es-ES' }]), null);
  assert.equal(pickGermanVoice(undefined), null);
  assert.equal(pickGermanVoice([{ identifier: 'at', language: 'de-AT' }, { identifier: 'de', language: 'de_DE' }]).identifier, 'de');
  assert.equal(pickGermanVoice([{ identifier: 'ch', language: 'de-CH' }]).identifier, 'ch');
});

test('el repaso espaciado usa los mismos intervalos que el backend (RNF-071)', () => {
  const kotlin = backendSource('UserState.kt');
  const now = new Date('2026-10-12T12:00:00.000Z');
  const mistake = calculateNextReview({ reviewStreak: 3 }, { correct: false }, now);
  const hint = calculateNextReview({ reviewStreak: 3 }, { correct: true, hintUsed: true }, now);
  assert.match(kotlin, new RegExp(`REVIEW_AFTER_MISTAKE_MINUTES = ${mistake.intervalMinutes}\\b`));
  assert.match(kotlin, new RegExp(`REVIEW_AFTER_HINT_MINUTES = ${hint.intervalMinutes}\\b`));
  assert.deepEqual([mistake.reviewStreak, hint.reviewStreak], [0, 0]);
  const days = [0, 1, 2, 3, 4, 9].map((reviewStreak) => (
    calculateNextReview({ reviewStreak }, { correct: true }, now).intervalMinutes / 1440
  ));
  assert.deepEqual(days, [1, 3, 7, 14, 30, 30]);
  assert.ok(kotlin.includes('REVIEW_SUCCESS_INTERVAL_DAYS = listOf(1, 3, 7, 14, 30)'));
});

test('la tendencia compara las últimas semanas sin juzgar (RF-099)', () => {
  const now = new Date(2026, 9, 15, 12); // jueves; la semana empieza el lunes 12
  const at = (day, hour = 12) => new Date(2026, 9, day, hour).toISOString();
  const empty = getWeeklyTrend([], now);
  assert.equal(empty.hasHistory, false);
  assert.deepEqual(empty.weeks.map((week) => week.weekStart), ['2026-09-21', '2026-09-28', '2026-10-05', '2026-10-12']);
  assert.equal(empty.weeks.at(-1).label, 'Esta semana');

  const sessions = [
    { completedAt: at(5), durationSeconds: 600 }, // lunes de la semana pasada
    { completedAt: at(11, 23), durationSeconds: 300 }, // domingo por la noche: aún semana pasada
    { completedAt: at(12, 0), durationSeconds: 1200 }, // lunes 00:00: ya esta semana
    { completedAt: at(14), durationSeconds: 90 },
    { completedAt: at(1), durationSeconds: 6000 }, // hace dos semanas
    { completedAt: new Date(2026, 8, 1).toISOString(), durationSeconds: 9999 }, // fuera del periodo
    { completedAt: 'no es fecha', durationSeconds: 60 },
  ];
  const trend = getWeeklyTrend(sessions, now);
  assert.deepEqual(trend.weeks.map((week) => week.minutes), [0, 100, 15, 21]);
  assert.deepEqual(trend.weeks.map((week) => week.sessions), [0, 1, 2, 2]);
  assert.equal(trend.weeks.at(-1).activeDays, 2);
  assert.equal(trend.minutesChange, 6);
  assert.match(trend.summary, /6 min más/);
  assert.match(getWeeklyTrend(sessions.slice(0, 2), now).summary, /Cada semana es distinta/);
});
