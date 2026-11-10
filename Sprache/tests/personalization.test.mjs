import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { lessons } from '../data/lessons.js';
import { getNewlyUnlockedAchievements, getWeeklyChallenges } from '../services/achievementService.js';
import { getDifficultySignal, getHomePracticeState } from '../services/homeService.js';
import {
  getFailedWordsReviewLesson,
  getQuestionCategory,
  getReviewTerms,
  getSpacedReviewLesson,
  interleaveByCategory,
} from '../services/lessonService.js';
import { LEARNING_LEVELS } from '../services/learningPathService.js';

const now = new Date(2026, 9, 15, 12); // jueves; la semana empieza el lunes 12
const at = (day, hour = 12) => new Date(2026, 9, day, hour).toISOString();
const session = (day, extra = {}) => ({ activityId: 'vocabulary', completedAt: at(day), durationSeconds: 600, ...extra });
const targets = (sessions, profile) => Object.fromEntries(
  getWeeklyChallenges(sessions, now, profile).map((challenge) => [challenge.id, challenge.target]),
);

test('los retos semanales se adaptan a la meta diaria y a la semana anterior (RF-109)', () => {
  assert.deepEqual(targets([]), { 'practice-days': 3, 'completed-sessions': 3, 'practice-time': 15, 'new-words': 5 });
  const lastWeek = [session(5), session(6), session(7), session(8), session(8, { completedAt: at(8, 18) })];
  assert.equal(targets(lastWeek)['practice-days'], 5);
  assert.equal(targets(lastWeek)['completed-sessions'], 6);
  const busyWeek = [5, 6, 7, 8, 9, 10, 11].flatMap((day) => [session(day), session(day, { completedAt: at(day, 18) })]);
  assert.equal(targets(busyWeek)['practice-days'], 5);
  assert.equal(targets(busyWeek)['completed-sessions'], 7);
  // Practicar esta semana no mueve la meta: se fija con la semana anterior.
  assert.deepEqual(targets([...lastWeek, session(12), session(13)]), targets(lastWeek));
  assert.deepEqual([5, 10, 20, 30, 240].map((dailyGoal) => targets([], { dailyGoal })['practice-time']), [15, 15, 30, 45, 90]);

  // El reto de repaso solo existe si hay algo que repasar, y se completa con un repaso.
  assert.equal(targets([], { failedWords: { haus: {} } })['review-words'], 1);
  const reviewed = getWeeklyChallenges([session(13, { activityId: 'failed-words-review' })], now, {});
  assert.equal(reviewed.find((challenge) => challenge.id === 'review-words').completed, true);
  const notices = getNewlyUnlockedAchievements([], [session(13, { activityId: 'spaced-review' })], now, { failedWords: { haus: {} } });
  assert.ok(notices.some((notice) => notice.id === 'challenge-review-words'));

  // Mismas reglas que el backend.
  const kotlin = readFileSync(new URL('../../backend-to-ktor/src/main/kotlin/com/sprache/Gamification.kt', import.meta.url), 'utf8');
  ['coerceIn(3, 5)', 'coerceIn(3, 7)', '(dailyGoal * 3 + 1) / 2).coerceIn(15, 90)', '"review-words", "Segunda oportunidad"']
    .forEach((rule) => assert.ok(kotlin.includes(rule), `El backend debe aplicar ${rule}`));
});

test('los repasos intercalan categorías o siguen la prioridad, según la preferencia (RF-117)', () => {
  assert.deepEqual(interleaveByCategory(['a1', 'a2', 'b1', 'a3', 'c1'], (item) => item[0]), ['a1', 'b1', 'c1', 'a2', 'a3']);
  assert.deepEqual(interleaveByCategory([], () => 'x'), []);

  const question = (lessonId, index) => lessons.find((lesson) => lesson.id === lessonId).questions[index];
  const failedWords = {};
  [['vocabulary-basics', 0], ['vocabulary-basics', 1], ['word-order-basics', 0], ['word-order-basics', 1]].forEach(([lessonId, index], order) => {
    const item = question(lessonId, index);
    failedWords[`w${order}`] = { question: item, lastFailedAt: at(1 + order) };
  });
  const byPriority = getFailedWordsReviewLesson(failedWords, 10, 'priority').questions;
  const interleaved = getFailedWordsReviewLesson(failedWords).questions;
  const categories = (questions) => questions.map(getQuestionCategory);
  assert.deepEqual(categories(byPriority), ['Vocabulario', 'Vocabulario', 'Gramática', 'Gramática']);
  assert.deepEqual(categories(interleaved), ['Vocabulario', 'Gramática', 'Vocabulario', 'Gramática']);
  assert.deepEqual(interleaved.map((item) => item.id).sort(), byPriority.map((item) => item.id).sort());

  // La preferencia del perfil llega a Inicio, y las palabras se envían en el orden mostrado.
  const mixed = getHomePracticeState({ sessions: [], failedWords, preferences: {} }).failedWordsLesson;
  const ordered = getHomePracticeState({ sessions: [], failedWords, preferences: { reviewOrder: 'priority' } }).failedWordsLesson;
  assert.deepEqual(categories(mixed.questions), categories(interleaved));
  assert.deepEqual(categories(ordered.questions), categories(byPriority));
  assert.deepEqual(getReviewTerms(ordered), byPriority.map((item) => item.vocabulary?.term || item.word));

  const wordProgress = Object.fromEntries(byPriority.map((item, index) => {
    const term = item.vocabulary?.term || item.word;
    return [term.toLowerCase(), { term, nextReviewAt: at(1 + index) }];
  }));
  const spaced = getSpacedReviewLesson(wordProgress, now);
  assert.equal(spaced.questions.length, 4);
  assert.notDeepEqual(categories(spaced.questions), categories(getSpacedReviewLesson(wordProgress, now, 5, 'priority').questions));
});

test('la recomendación se adapta a los resultados recientes en ambos sentidos (RF-124)', () => {
  const result = (correct, activityId = 'vocabulary-greetings', day = 10) => ({
    activityId, completedAt: at(day), durationSeconds: 120, correctAnswers: correct, totalQuestions: 3,
  });
  assert.equal(getDifficultySignal([]).level, 'steady');
  assert.equal(getDifficultySignal([result(0), result(0)]).level, 'steady', 'Con menos de 3 prácticas no se decide nada.');
  assert.equal(getDifficultySignal([result(3), result(1), result(1), result(1)]).level, 'reinforce');
  assert.equal(getDifficultySignal([result(0), result(3), result(3), result(3)]).level, 'stretch');
  assert.equal(getDifficultySignal([result(3), result(3), result(2)]).level, 'steady');
  assert.equal(getDifficultySignal([result(1), result(1), result(1)]).accuracy, 33);

  const base = { wordProgress: {}, failedWords: {}, preferences: {} };
  const steady = getHomePracticeState({ ...base, sessions: [] });
  assert.equal(steady.kind, 'learning-path');
  assert.equal(steady.stretch, null);

  // Costó: primero las palabras falladas…
  const struggling = [result(1, 'vocabulary', 8), result(1, 'vocabulary-greetings', 9), result(1, 'vocabulary-food', 10)];
  const failedWords = { haus: { question: lessons[0].questions[0], lastFailedAt: at(9) } };
  const withMistakes = getHomePracticeState({ ...base, sessions: struggling, failedWords });
  assert.equal(withMistakes.kind, 'reinforce');
  assert.equal(withMistakes.activityId, 'failed-words-review');
  assert.match(withMistakes.description, /acertaste el 33 %/);
  assert.equal(withMistakes.failedWordsLesson, null, 'El repaso no se ofrece dos veces.');
  // …y si no hay, repetir la práctica más reciente que salió mal.
  const repeat = getHomePracticeState({ ...base, sessions: struggling });
  assert.equal(repeat.kind, 'reinforce');
  assert.equal(repeat.activityId, 'vocabulary-food');
  assert.ok(repeat.lesson.questions.length > 0);
  // Una lección a medias sigue teniendo prioridad sobre el refuerzo.
  const resumed = getHomePracticeState({ ...base, sessions: struggling, activeLessonProgress: { activityId: 'vocabulary', questionIndex: 1 } });
  assert.equal(resumed.kind, 'resume');

  // Va sobrado: se mantiene la ruta y se ofrece además el reto del nivel.
  const excelling = [result(3, 'vocabulary', 8), result(3, 'vocabulary-greetings', 9), result(3, 'vocabulary-food', 10)];
  const stretched = getHomePracticeState({ ...base, sessions: excelling });
  assert.equal(stretched.kind, 'learning-path');
  const a1Challenge = LEARNING_LEVELS[0].activityIds.find((id) => id.startsWith('challenge-'));
  assert.deepEqual(stretched.stretch.navigationParams, { activityId: a1Challenge });
  // Hecho el reto, ya no se vuelve a ofrecer.
  const afterChallenge = getHomePracticeState({ ...base, sessions: [...excelling, result(3, a1Challenge, 11)] });
  assert.equal(afterChallenge.stretch, null);
});
