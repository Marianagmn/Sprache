import assert from 'node:assert/strict';
import test from 'node:test';
import { getHomePracticeState } from '../services/homeService.js';
import { getRecommendedActivity } from '../services/activityService.js';
import { getLessonByActivityId } from '../services/lessonService.js';

test('Home ofrece una práctica inicial válida a un perfil nuevo', () => {
  const practice = getHomePracticeState({ sessions: [], wordProgress: {}, failedWords: {} });

  assert.ok(['recommendation', 'learning-path'].includes(practice.kind));
  assert.ok(practice.activityId === getRecommendedActivity([]).id || practice.kind === 'learning-path');
  assert.ok(practice.lesson?.questions.length > 0);
  assert.deepEqual(practice.navigationParams, { activityId: practice.activityId });
  assert.equal(practice.failedWordsLesson, null);
});

test('Home pone primero una lección en curso y limita el indicador a sus preguntas', () => {
  const lesson = getLessonByActivityId('vocabulary-greetings');
  const practice = getHomePracticeState({
    sessions: [],
    activeLessonProgress: { activityId: lesson.activityId, questionIndex: 900 },
  });

  assert.equal(practice.kind, 'resume');
  assert.equal(practice.title, lesson.title);
  assert.equal(practice.description, `Vas por la pregunta ${lesson.questions.length} de ${lesson.questions.length}`);
  assert.deepEqual(practice.navigationParams.resumeProgress, {
    activityId: lesson.activityId,
    questionIndex: 900,
  });
});

test('Home retoma el mismo conjunto de preguntas de un repaso guardado', () => {
  const savedReview = {
    id: 'spaced-review',
    activityId: 'spaced-review',
    title: 'Repaso guardado',
    questions: [{ id: 'saved-question', prompt: 'Pregunta guardada', answer: 'Antwort' }],
  };
  const resumeProgress = {
    activityId: 'spaced-review',
    questionIndex: 0,
    reviewLesson: savedReview,
    completionId: 'stable-completion-id',
    completionPayload: { answers: [{ 0: 'Antwort' }], durationSeconds: 42 },
  };
  const practice = getHomePracticeState({
    sessions: [],
    activeLessonProgress: resumeProgress,
  });

  assert.equal(practice.kind, 'resume');
  assert.equal(practice.lesson, savedReview);
  assert.equal(practice.navigationParams.reviewLesson, savedReview);
  assert.equal(practice.navigationParams.resumeProgress, resumeProgress);
  assert.equal(practice.navigationParams.resumeProgress.completionId, 'stable-completion-id');
  assert.deepEqual(practice.navigationParams.resumeProgress.completionPayload, {
    answers: [{ 0: 'Antwort' }],
    durationSeconds: 42,
  });
});