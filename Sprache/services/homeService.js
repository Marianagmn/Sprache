import { getActivityMinutes, getRecommendedActivity } from './activityService.js';
import { getActivityById } from '../data/Activities.js';
import {
  getFailedWordsReviewLesson,
  getLessonByActivityId,
  getSpacedReviewLesson,
} from './lessonService.js';
import { getLearningPath } from './learningPathService.js';

const REVIEW_ACTIVITY_IDS = new Set(['spaced-review', 'failed-words-review']);

/** Duraciones de sesión que se pueden elegir en Inicio; null significa sin límite. */
export const SESSION_TIME_OPTIONS = [
  { value: 5, label: '5 min' },
  { value: 10, label: '10 min' },
  { value: 15, label: '15 min' },
  { value: null, label: 'Sin límite' },
];

const ADAPTIVE_WINDOW = 3;

/**
 * Señal de dificultad a partir de las últimas prácticas con preguntas:
 * - 'reinforce': en las 3 últimas se acertó menos del 60 % en conjunto → conviene afianzar;
 * - 'stretch': en las 3 últimas se acertó al menos el 90 % en cada una → se puede subir el reto;
 * - 'steady': en cualquier otro caso (o con menos de 3 prácticas).
 */
export function getDifficultySignal(sessions = []) {
  const recent = (Array.isArray(sessions) ? sessions : [])
    .filter((session) => Number.isFinite(session?.totalQuestions) && session.totalQuestions > 0)
    .slice(-ADAPTIVE_WINDOW);
  const total = recent.reduce((sum, session) => sum + session.totalQuestions, 0);
  const correct = recent.reduce((sum, session) => sum + Math.max(0, session.correctAnswers || 0), 0);
  const accuracy = total > 0 ? correct / total : null;
  let level = 'steady';
  if (recent.length >= ADAPTIVE_WINDOW) {
    if (accuracy < 0.6) level = 'reinforce';
    else if (recent.every((session) => (session.correctAnswers || 0) / session.totalQuestions >= 0.9)) level = 'stretch';
  }
  return { level, accuracy: accuracy === null ? null : Math.round(accuracy * 100), sessions: recent.length, recent };
}

export function getSessionMinutes(user = {}) {
  const minutes = user.preferences?.sessionMinutes;
  return Number.isFinite(minutes) && minutes > 0 ? minutes : null;
}

export function getHomePracticeState(user = {}) {
  const sessions = Array.isArray(user.sessions) ? user.sessions : [];
  const activeLessonProgress = user.activeLessonProgress;
  const wordProgress = user.wordProgress || {};
  const failedWords = user.failedWords || {};
  const reviewOrder = user.preferences?.reviewOrder === 'priority' ? 'priority' : 'interleaved';
  const difficulty = getDifficultySignal(sessions);
  const spacedReviewLesson = activeLessonProgress?.activityId === 'spaced-review'
    ? activeLessonProgress.reviewLesson || getSpacedReviewLesson(wordProgress, new Date(), 5, reviewOrder)
    : getSpacedReviewLesson(wordProgress, new Date(), 5, reviewOrder);
  const failedWordsLesson = activeLessonProgress?.activityId === 'failed-words-review'
    ? activeLessonProgress.reviewLesson || getFailedWordsReviewLesson(failedWords, 10, reviewOrder)
    : getFailedWordsReviewLesson(failedWords, 10, reviewOrder);
  const activeLesson = activeLessonProgress?.activityId === 'spaced-review'
    ? spacedReviewLesson
    : activeLessonProgress?.activityId === 'failed-words-review'
      ? failedWordsLesson
      : getLessonByActivityId(activeLessonProgress?.activityId);
  const hasInProgressLesson = Boolean(activeLessonProgress && activeLesson);
  const hasReview = Boolean(spacedReviewLesson);
  const learningPath = getLearningPath(sessions, user.placementAssessment);
  const nextPathLesson = learningPath.nextLesson;
  const sessionMinutes = getSessionMinutes(user);
  const pathLessonMinutes = nextPathLesson ? getActivityMinutes(nextPathLesson) : null;
  // La ruta manda mientras su siguiente lección quepa en el tiempo que el usuario tiene ahora.
  const pathLessonFits = sessionMinutes === null || (pathLessonMinutes !== null && pathLessonMinutes <= sessionMinutes);
  const hasPathLesson = !hasReview && Boolean(nextPathLesson) && pathLessonFits;
  const recommendation = getRecommendedActivity(sessions, sessionMinutes, {
    levelCode: learningPath.recommendedLevel,
  });

  if (hasInProgressLesson) {
    const questionNumber = Math.min(
      Math.max(0, Number(activeLessonProgress.questionIndex) || 0) + 1,
      activeLesson.questions.length,
    );
    return {
      kind: 'resume',
      title: activeLesson.title,
      description: `Vas por la pregunta ${questionNumber} de ${activeLesson.questions.length}`,
      time: 'Retomar',
      iconName: 'play',
      activityId: activeLessonProgress.activityId,
      lesson: activeLesson,
      navigationParams: {
        activityId: activeLessonProgress.activityId,
        resumeProgress: activeLessonProgress,
        ...(REVIEW_ACTIVITY_IDS.has(activeLessonProgress.activityId) ? { reviewLesson: activeLesson } : {}),
      },
      failedWordsLesson,
    };
  }

  // Dificultad adaptativa: si las últimas prácticas costaron, primero se afianza lo fallado.
  if (difficulty.level === 'reinforce') {
    const reason = `En tus últimas ${difficulty.sessions} prácticas acertaste el ${difficulty.accuracy} %.`;
    if (failedWordsLesson) {
      const count = failedWordsLesson.questions.length;
      return {
        kind: 'reinforce',
        title: 'Afianza lo que costó',
        description: `${reason} Repasa ${count === 1 ? 'la palabra que falló' : `las ${count} palabras que fallaron`} antes de seguir avanzando.`,
        time: '',
        iconName: 'refresh',
        activityId: failedWordsLesson.activityId,
        lesson: failedWordsLesson,
        navigationParams: { activityId: failedWordsLesson.activityId, reviewLesson: failedWordsLesson },
        difficulty,
        failedWordsLesson: null,
      };
    }
    const hardest = [...difficulty.recent].reverse()
      .filter((session) => session.correctAnswers / session.totalQuestions < 0.6)
      .map((session) => getActivityById(session.activityId))
      .find((activity) => activity && getLessonByActivityId(activity.id));
    if (hardest) {
      return {
        kind: 'reinforce',
        title: hardest.title,
        description: `${reason} Repetir esta práctica te ayudará a afianzarla antes de seguir.`,
        time: hardest.time,
        iconName: hardest.iconName,
        activityId: hardest.id,
        lesson: getLessonByActivityId(hardest.id),
        navigationParams: { activityId: hardest.id },
        difficulty,
        failedWordsLesson,
      };
    }
  }

  // Y si van sobradas, se ofrece además el reto del nivel (sin quitar la recomendación habitual).
  const completedIds = new Set(sessions.map((session) => session.activityId));
  const currentLevel = learningPath.levels.find((level) => level.code === (nextPathLesson?.levelCode || learningPath.recommendedLevel));
  const challengeLesson = difficulty.level === 'stretch'
    ? (currentLevel?.lessons || []).find((lesson) => lesson.id.startsWith('challenge-') && !completedIds.has(lesson.id) && getLessonByActivityId(lesson.id))
    : null;
  const stretch = challengeLesson ? {
    title: challengeLesson.title,
    description: `Tus últimas ${difficulty.sessions} prácticas salieron casi perfectas. Si te apetece algo más exigente, prueba el reto de ${currentLevel.code}.`,
    time: challengeLesson.time,
    navigationParams: { activityId: challengeLesson.id },
  } : null;

  if (hasReview) {
    return {
      kind: 'spaced-review',
      title: 'Repasar palabras',
      description: `Tienes ${spacedReviewLesson.questions.length} ${spacedReviewLesson.questions.length === 1 ? 'palabra lista' : 'palabras listas'} para repasar.`,
      time: '',
      iconName: 'refresh',
      activityId: spacedReviewLesson.activityId,
      lesson: spacedReviewLesson,
      navigationParams: { activityId: spacedReviewLesson.activityId, reviewLesson: spacedReviewLesson },
      failedWordsLesson,
    };
  }

  if (hasPathLesson) {
    return {
      kind: 'learning-path',
      difficulty,
      stretch,
      title: nextPathLesson.title,
      description: `Es el siguiente paso de tu ruta de nivel ${nextPathLesson.levelCode}. ${nextPathLesson.time}`,
      time: nextPathLesson.time,
      iconName: 'school-outline',
      activityId: nextPathLesson.id,
      lesson: getLessonByActivityId(nextPathLesson.id),
      navigationParams: { activityId: nextPathLesson.id },
      failedWordsLesson,
    };
  }

  if (sessionMinutes !== null) {
    const minutes = getActivityMinutes(recommendation);
    const fits = recommendation.fitsAvailableTime !== false;
    return {
      kind: 'time-fit',
      difficulty,
      stretch,
      title: recommendation.title,
      description: fits
        ? `Cabe en tus ${sessionMinutes} min. ${nextPathLesson ? `Tu ruta sigue con “${nextPathLesson.title}” (${nextPathLesson.time}) cuando tengas más tiempo.` : recommendation.description}`
        : `Es la práctica más corta de tu nivel (${minutes} min); no hay ninguna de ${sessionMinutes} min o menos.`,
      time: recommendation.time,
      iconName: recommendation.iconName,
      activityId: recommendation.id,
      lesson: getLessonByActivityId(recommendation.id),
      navigationParams: { activityId: recommendation.id },
      fitsAvailableTime: fits,
      failedWordsLesson,
    };
  }

  return {
    kind: 'recommendation',
    difficulty,
    stretch,
    title: recommendation.title,
    description: recommendation.description,
    time: recommendation.time,
    iconName: recommendation.iconName,
    activityId: recommendation.id,
    lesson: getLessonByActivityId(recommendation.id),
    navigationParams: { activityId: recommendation.id },
    failedWordsLesson,
  };
}