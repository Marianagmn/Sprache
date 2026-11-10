import { lessons } from '../data/lessons.js';
import { activities } from '../data/Activities.js';
import { getDueWords } from './spacedRepetitionService.js';

const categoryByActivityId = Object.fromEntries(activities.map((activity) => [activity.id, activity.category]));

/** Órdenes de repaso que el usuario puede elegir en Perfil (`preferences.reviewOrder`). */
export const REVIEW_ORDERS = ['interleaved', 'priority'];

/**
 * Intercala elementos de distintas categorías por turnos, respetando la prioridad dentro de cada
 * una: A1 A2 B1 A3 → A1 B1 A2 A3. Misma regla que `interleaveByCategory` en el backend.
 */
export function interleaveByCategory(items, getCategory) {
  const groups = new Map();
  items.forEach((item) => {
    const category = getCategory(item);
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(item);
  });
  const queues = [...groups.values()];
  const result = [];
  while (queues.some((queue) => queue.length > 0)) {
    queues.forEach((queue) => {
      if (queue.length > 0) result.push(queue.shift());
    });
  }
  return result;
}

/** Categoría de la actividad a la que pertenece una pregunta (por id o por su palabra). */
export function getQuestionCategory(question) {
  const term = normalizeTerm(question?.vocabulary?.term) || normalizeTerm(question?.word);
  const lesson = lessons.find((item) => (item.questions || []).some((candidate) => (
    candidate.id === question?.id
    || (term && (normalizeTerm(candidate.vocabulary?.term) || normalizeTerm(candidate.word)) === term)
  )));
  return categoryByActivityId[lesson?.activityId] || question?.type || 'multiple-choice';
}

function orderReviewQuestions(questions, order) {
  return order === 'priority' ? questions : interleaveByCategory(questions, getQuestionCategory);
}

/** Palabras de un repaso en el orden mostrado; el servidor corrige exactamente ese repaso. */
export function getReviewTerms(lesson) {
  return (lesson?.questions || []).map((question) => (question.vocabulary?.term || question.word || '').trim());
}

const lessonsByActivityId = Object.fromEntries(
  lessons.map((lesson) => [lesson.activityId, lesson]),
);

export function getLessonByActivityId(activityId) {
  return lessonsByActivityId[activityId] ?? null;
}

function normalizeTerm(value) {
  return typeof value === 'string' ? value.trim().toLocaleLowerCase() : '';
}

export function getSpacedReviewLesson(wordProgress, now = new Date(), limit = 5, order = 'interleaved') {
  const dueWords = getDueWords(wordProgress, now, limit);
  const allQuestions = lessons.flatMap((lesson) => lesson.questions || []);
  const reviewQuestions = dueWords.reduce((questions, dueWord, index) => {
    const expectedTerm = normalizeTerm(dueWord.term);
    const template = allQuestions.find((question) => (
      normalizeTerm(question.vocabulary?.term) === expectedTerm
      || normalizeTerm(question.word) === expectedTerm
    ));

    if (template) {
      questions.push({ ...template, id: `review-${index}-${template.id}` });
    }
    return questions;
  }, []);

  if (!reviewQuestions.length) return null;

  return {
    id: 'spaced-review',
    title: 'Repaso de palabras',
    activityId: 'spaced-review',
    durationMinutes: Math.max(1, Math.ceil(reviewQuestions.length * 0.5)),
    questions: orderReviewQuestions(reviewQuestions, order),
  };
}

export function getFailedWordsReviewLesson(failedWords, limit = 10, order = 'interleaved') {
  const reviewQuestions = Object.entries(failedWords || {})
    .sort(([, first], [, second]) => (
      new Date(first.lastFailedAt || 0).getTime() - new Date(second.lastFailedAt || 0).getTime()
    ))
    .slice(0, Math.max(0, limit))
    .flatMap(([key, failedWord], index) => (
      failedWord?.question
        ? [{ ...failedWord.question, id: `failed-review-${index}-${key}` }]
        : []
    ));

  if (!reviewQuestions.length) return null;

  return {
    id: 'failed-words-review',
    title: 'Repasar palabras',
    activityId: 'failed-words-review',
    durationMinutes: Math.max(1, Math.ceil(reviewQuestions.length * 0.5)),
    questions: orderReviewQuestions(reviewQuestions, order),
  };
}
