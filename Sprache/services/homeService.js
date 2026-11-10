import { getActivityMinutes, getRecommendedActivity } from './activityService.js';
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

export function getSessionMinutes(user = {}) {
  const minutes = user.preferences?.sessionMinutes;
  return Number.isFinite(minutes) && minutes > 0 ? minutes : null;
}

export function getHomePracticeState(user = {}) {
  const sessions = Array.isArray(user.sessions) ? user.sessions : [];
  const activeLessonProgress = user.activeLessonProgress;
  const wordProgress = user.wordProgress || {};
  const failedWords = user.failedWords || {};
  const spacedReviewLesson = activeLessonProgress?.activityId === 'spaced-review'
    ? activeLessonProgress.reviewLesson || getSpacedReviewLesson(wordProgress)
    : getSpacedReviewLesson(wordProgress);
  const failedWordsLesson = activeLessonProgress?.activityId === 'failed-words-review'
    ? activeLessonProgress.reviewLesson || getFailedWordsReviewLesson(failedWords)
    : getFailedWordsReviewLesson(failedWords);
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