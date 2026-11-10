import { getRecommendedActivity } from './activityService.js';
import {
  getFailedWordsReviewLesson,
  getLessonByActivityId,
  getSpacedReviewLesson,
} from './lessonService.js';
import { getLearningPath } from './learningPathService.js';

const REVIEW_ACTIVITY_IDS = new Set(['spaced-review', 'failed-words-review']);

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
  const hasPathLesson = !hasReview && Boolean(nextPathLesson);
  const recommendation = getRecommendedActivity(sessions);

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