import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { activities } from '../data/Activities.js';
import { challengeLessons, lessons, listeningLesson, vocabularyLesson } from '../data/lessons.js';
import {
  getActivities,
  filterActivities,
  filterActivitiesByLevel,
  filterActivitiesByLevelAndCategory,
  getRecommendedActivity,
} from '../services/activityService.js';
import { getFailedWordsReviewLesson, getLessonByActivityId } from '../services/lessonService.js';
import {
  buildLessonCompletion,
  calculateSessionSummary,
  getCorrectAnswerFeedback,
  isQuestionAnswerCorrect,
  updateFailedWords,
} from '../services/lessonProgressService.js';
import { getSpacedReviewLesson } from '../services/lessonService.js';
import { calculateNextReview, getDueWords } from '../services/spacedRepetitionService.js';
import { evaluatePlacement, PLACEMENT_QUESTIONS, skipPlacementAssessment } from '../services/placementAssessmentService.js';
import { getLearningPath, LEARNING_LEVELS } from '../services/learningPathService.js';
import { deriveProgress, getWeeklyActivity, recordActivity, resetProgress } from '../services/progressService.js';
import { getAchievements, getExperience, getNewlyUnlockedAchievements, getWeeklyChallenges } from '../services/achievementService.js';
import { colors } from '../theme.js';
import { readingLessons } from '../data/readingLessons.js';
import { theoryModules } from '../data/theoryModules.js';
import { getCompletedTheoryLessonCount, updateLearningProgress } from '../services/learningProgressService.js';
import { MASCOT_ACCESSORIES, getMascotProgress, selectMascotAccessory } from '../services/mascotRewardsService.js';

const referenceDate = new Date(2026, 9, 14, 12, 0, 0);

const emptyUser = {
  dailyGoal: 10,
  sessions: [],
  todayMinutes: 0,
  studiedMinutes: 0,
  learnedWords: 0,
  streak: 0,
};

function getContrastRatio(foreground, background) {
  const luminance = (hex) => {
    const channels = hex.match(/[A-Fa-f0-9]{2}/g).map((channel) => parseInt(channel, 16) / 255);
    const [red, green, blue] = channels.map((channel) => (
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    ));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const values = [luminance(foreground), luminance(background)].sort((first, second) => second - first);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test('los colores de texto y feedback cumplen contraste WCAG AA para texto normal', () => {
  assert.ok(getContrastRatio(colors.redText, colors.redSoft) >= 4.5);
  assert.ok(getContrastRatio(colors.muted, colors.background) >= 4.5);
  assert.ok(getContrastRatio(colors.muted, colors.goldSoft) >= 4.5);
  assert.ok(getContrastRatio(colors.success, colors.successSoft) >= 4.5);
});

test('el catálogo tiene IDs únicos y cada actividad apunta a una lección', () => {
  const listedActivities = getActivities();
  const ids = listedActivities.map((activity) => activity.id);

  assert.deepEqual(ids, activities.map((activity) => activity.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(listedActivities.every((activity) => getLessonByActivityId(activity.id)));
  assert.equal(getRecommendedActivity([]).id, vocabularyLesson.activityId);
});

test('el catálogo local y el de Ktor tienen IDs únicos y campos sincronizados', () => {
  const backendActivities = JSON.parse(readFileSync(
    new URL('../../backend-to-ktor/data/json/activities.json', import.meta.url),
    'utf8',
  ));
  const fields = ['id', 'title', 'description', 'time', 'iconName', 'category', 'levelCode', 'topic'];

  assert.equal(new Set(backendActivities.map((activity) => activity.id)).size, backendActivities.length);
  assert.equal(backendActivities.length, activities.length);
  assert.deepEqual(
    backendActivities.map((activity) => Object.fromEntries(fields.map((field) => [field, activity[field]]))),
    activities.map((activity) => Object.fromEntries(fields.map((field) => [field, activity[field]]))),
  );
});

test('las lecturas y los módulos teóricos están completos y distribuidos de A1 a B2', () => {
  assert.deepEqual(readingLessons.map((reading) => reading.level), ['A1', 'A2', 'B1', 'B2']);
  assert.ok(readingLessons.every((reading) => (
    reading.text && reading.translation && reading.vocabulary.length > 0
      && reading.questions.length > 0
      && reading.questions.every((question) => question.options.includes(question.answer) && question.explanation)
  )));
  assert.deepEqual(theoryModules.map((module) => module.level), ['A1', 'A1', 'A2', 'A2', 'B1', 'B1', 'B2', 'B2']);
  assert.ok(theoryModules.every((module) => module.lessons.length > 0 && module.lessons.every((lesson) => (
    lesson.explanation && lesson.rules.length > 0 && lesson.examples.length > 0
      && lesson.exercises.length > 0
      && lesson.exercises.every((exercise) => (
        exercise.options.includes(exercise.answer) && exercise.explanation && exercise.term
      ))
  ))));
});

test('el progreso de lecturas y teoría se fusiona por identificador', () => {
  const progress = updateLearningProgress({}, 'readings', 'reading-a1-first-day', {
    correctQuestionIds: ['a1-q1'],
  });
  const updated = updateLearningProgress(progress, 'readings', 'reading-a1-first-day', {
    correctQuestionIds: ['a1-q2'],
    completed: true,
  });
  const theory = updateLearningProgress({}, 'theory', 'theory-foundations', {
    completedLessonIds: ['alphabet-pronunciation'],
  });
  const firstPlayback = updateLearningProgress({}, 'pronunciation', 'lesson-word-Hallo', {
    playCountIncrement: 1,
  });
  const repeatedPlayback = updateLearningProgress(firstPlayback, 'pronunciation', 'lesson-word-Hallo', {
    playCountIncrement: 1,
  });

  assert.deepEqual(updated.readings['reading-a1-first-day'], {
    correctQuestionIds: ['a1-q1', 'a1-q2'],
    completed: true,
  });
  assert.equal(getCompletedTheoryLessonCount(theory.theory), 1);
  assert.equal(repeatedPlayback.pronunciation['lesson-word-Hallo'].playCount, 2);
  assert.throws(() => updateLearningProgress({}, 'unknown', 'item', { completed: true }), /válidos/);
});

test('las rachas desbloquean accesorios permanentes y los días aprendidos se acumulan', () => {
  const sessions = [
    { completedAt: new Date(2026, 9, 12, 12).toISOString() },
    { completedAt: new Date(2026, 9, 13, 12).toISOString() },
  ];
  const user = { ...emptyUser, sessions };
  const thirdConsecutiveDay = recordActivity(user, {
    activityId: 'lesson',
    completedAt: new Date(2026, 9, 14, 12).toISOString(),
  });

  assert.equal(thirdConsecutiveDay.streak, 3);
  assert.equal(thirdConsecutiveDay.totalLearningDays, 3);
  assert.equal(thirdConsecutiveDay.longestStreak, 3);
  assert.deepEqual(thirdConsecutiveDay.mascot.unlockedAccessoryIds, ['scarf', 'glasses']);
  assert.deepEqual(thirdConsecutiveDay.mascot.newlyUnlockedAccessoryIds, ['scarf', 'glasses']);

  const sameDaySession = recordActivity(thirdConsecutiveDay, {
    activityId: 'another-lesson',
    completedAt: new Date(2026, 9, 14, 18).toISOString(),
  });
  assert.equal(sameDaySession.totalLearningDays, 3);
  assert.deepEqual(sameDaySession.mascot.newlyUnlockedAccessoryIds, ['scarf', 'glasses']);

  const afterRest = recordActivity(sameDaySession, {
    activityId: 'lesson-after-rest',
    completedAt: new Date(2026, 9, 18, 12).toISOString(),
  });
  assert.equal(afterRest.streak, 1);
  assert.equal(afterRest.totalLearningDays, 4);
  assert.equal(afterRest.longestStreak, 3);
  assert.deepEqual(afterRest.mascot.unlockedAccessoryIds, ['scarf', 'glasses']);
  assert.deepEqual(afterRest.mascot.newlyUnlockedAccessoryIds, ['scarf', 'glasses']);

  const migratedProgress = getMascotProgress({
    totalLearningDays: 8,
    longestStreak: 7,
    mascot: { unlockedAccessoryIds: ['scarf', 'glasses'] },
  }, []);
  assert.equal(migratedProgress.totalLearningDays, 8);
  assert.deepEqual(migratedProgress.mascot.unlockedAccessoryIds, ['scarf', 'glasses', 'bowtie', 'cap']);
  assert.equal(MASCOT_ACCESSORIES.length, 9);
});

test('la personalización solo permite elegir accesorios propios de cada categoría', () => {
  const unlocked = { unlockedAccessoryIds: ['scarf', 'glasses'], selectedAccessories: {} };
  const selected = selectMascotAccessory(unlocked, 'neck', 'scarf');

  assert.deepEqual(selected.selectedAccessories, { neck: 'scarf' });
  assert.deepEqual(selectMascotAccessory(selected, 'neck', null).selectedAccessories, { neck: null });
  assert.throws(() => selectMascotAccessory(unlocked, 'head', 'scarf'), /no corresponde/);
  assert.throws(() => selectMascotAccessory(unlocked, 'head', 'cap'), /Desbloquea/);
});

test('las lecciones están completas, agrupadas por nivel y tema, y accesibles desde la ruta', () => {
  assert.equal(lessons.length, activities.length);
  assert.ok(lessons.every((lesson) => lesson.questions.length >= 3));
  assert.ok(lessons.every((lesson) => lesson.questions.every((question) => {
    const hasValidAnswer = Array.isArray(question.options)
      ? question.options.includes(question.answer)
      : question.type === 'listening'
        ? question.questions?.length > 0 && question.questions.every((item) => item.options?.includes(item.correctAnswer))
        : typeof question.answer === 'string' && question.answer.trim().length > 0;

    return hasValidAnswer
      && question.vocabulary?.term
      && question.vocabulary?.translation
      && question.hint;
  })));
  assert.ok(activities.every((activity) => activity.levelCode && activity.topic));
  assert.ok(lessons.every((lesson) => ['A1', 'A2', 'B1', 'B2'].includes(lesson.level)), 'Todas las 152 lecciones deben tener nivel CEFR A1, A2, B1 o B2 (RF-067)');
  assert.equal(LEARNING_LEVELS.length, 4);
  assert.equal(LEARNING_LEVELS[0].activityIds.length, 8);
  assert.equal(LEARNING_LEVELS[1].activityIds.length, 23);
  assert.ok(LEARNING_LEVELS.every((level) => level.activityIds.some((id) => id.startsWith('challenge-'))));
  assert.ok(challengeLessons.every((lesson) => new Set(lesson.questions.map((question) => question.type || 'multiple-choice')).size >= 3));
  assert.ok(getLessonByActivityId('vocabulary-greetings'));
  assert.ok(getLessonByActivityId('vocabulary-study'));
  assert.ok(getLessonByActivityId('reading-conversation'));
  assert.ok(['Saludos', 'Comida', 'Transporte', 'Estudio', 'Conversación'].every((topic) => (
    activities.some((activity) => activity.topic === topic)
  )));
});

test('los filtros devuelven solo la categoría seleccionada', () => {
  const vocabActivities = activities.filter((activity) => activity.category === 'Vocabulario');
  const readingActivities = activities.filter((activity) => activity.category === 'Lectura');
  const grammarActivities = activities.filter((activity) => activity.category === 'Gramática');

  assert.deepEqual(filterActivities(activities, 'Todos'), activities);
  assert.deepEqual(filterActivities(activities, 'Vocabulario'), vocabActivities);
  assert.deepEqual(filterActivities(activities, 'Lectura'), readingActivities);
  assert.deepEqual(filterActivities(activities, 'Gramática'), grammarActivities);
});

test('el filtro por nivel solo muestra las lecciones de ese nivel', () => {
  assert.deepEqual(filterActivitiesByLevel(activities, 'Todos'), activities);
  assert.ok(filterActivitiesByLevel(activities, 'A1').every((activity) => activity.levelCode === 'A1'));
  assert.ok(filterActivitiesByLevel(activities, 'A2').every((activity) => activity.levelCode === 'A2'));
});

test('los filtros de nivel y categoría se pueden combinar y admiten resultado vacío', () => {
  const combined = filterActivitiesByLevelAndCategory(activities, 'A1', 'Lectura');

  assert.ok(combined.length > 0);
  assert.ok(combined.every((activity) => activity.levelCode === 'A1' && activity.category === 'Lectura'));
  assert.deepEqual(filterActivitiesByLevelAndCategory(activities, 'A1', 'Categoría inexistente'), []);
});

test('una actividad desconocida no abre otra lección por defecto', () => {
  assert.equal(getLessonByActivityId('not-yet-implemented'), null);
});

test('completar una lección registra duración real, aciertos, vocabulario y práctica por palabra', () => {
  const completion = buildLessonCompletion(vocabularyLesson, ['Haus', 'Puerta', 'Morgen'], undefined, [true, false, true], 93);
  const updatedUser = recordActivity(emptyUser, completion, referenceDate);
  const [session] = updatedUser.sessions;

  assert.equal(session.activityId, vocabularyLesson.activityId);
  assert.equal(session.completedAt, referenceDate.toISOString());
  assert.equal(session.durationSeconds, 93);
  assert.equal(session.durationSource, 'measured');
  assert.equal(session.correctAnswers, 2);
  assert.equal(session.totalQuestions, vocabularyLesson.questions.length);
  assert.deepEqual(session.learnedWords, [
    vocabularyLesson.questions[0].vocabulary,
    vocabularyLesson.questions[2].vocabulary,
  ]);
  assert.deepEqual(updatedUser.wordProgress, {
    haus: {
      term: 'Haus',
      translation: 'casa',
      correctAnswers: 1,
      mistakes: 0,
      hints: 1,
      lastPracticedAt: referenceDate.toISOString(),
      reviewStreak: 0,
      intervalMinutes: 240,
      nextReviewAt: new Date(referenceDate.getTime() + 4 * 60 * 60 * 1000).toISOString(),
    },
    buch: {
      term: 'Buch',
      translation: 'libro',
      correctAnswers: 0,
      mistakes: 1,
      hints: 0,
      lastPracticedAt: referenceDate.toISOString(),
      reviewStreak: 0,
      intervalMinutes: 10,
      nextReviewAt: new Date(referenceDate.getTime() + 10 * 60 * 1000).toISOString(),
    },
    'guten morgen': {
      term: 'Guten Morgen',
      translation: 'buenos días',
      correctAnswers: 1,
      mistakes: 0,
      hints: 1,
      lastPracticedAt: referenceDate.toISOString(),
      reviewStreak: 0,
      intervalMinutes: 240,
      nextReviewAt: new Date(referenceDate.getTime() + 4 * 60 * 60 * 1000).toISOString(),
    },
  });
  assert.equal(updatedUser.studiedSeconds, 93);
  assert.equal(updatedUser.studiedMinutes, 93 / 60);
  assert.equal(updatedUser.learnedWords, 2);
  assert.equal(updatedUser.todaySeconds, 93);
  assert.equal(updatedUser.totalSessions, 1);
  assert.equal(updatedUser.totalQuestions, 3);
  assert.equal(updatedUser.correctAnswers, 2);
  assert.equal(updatedUser.accuracy, 67);
  assert.equal(updatedUser.streak, 1);
});

test('el resumen de sesión refleja resultados, duración y experiencia guardados', () => {
  const completion = buildLessonCompletion(
    vocabularyLesson,
    ['Haus', 'Puerta', 'Morgen'],
    vocabularyLesson.activityId,
    [true, false, true],
    93,
  );
  const updatedUser = recordActivity(emptyUser, completion, referenceDate);
  const [session] = updatedUser.sessions;
  const summary = calculateSessionSummary(session.correctAnswers, session.totalQuestions);
  const previousExperience = getExperience([]);
  const currentExperience = getExperience(updatedUser.sessions);

  assert.deepEqual(summary, { correctAnswers: 2, totalQuestions: 3, percentage: 67 });
  assert.equal(session.durationSeconds, 93);
  assert.equal(Math.floor(session.durationSeconds / 60), 1);
  assert.equal(currentExperience.xp - previousExperience.xp, 41);
});

test('las respuestas correctas se validan igual en las lecciones y al guardar la sesión', () => {
  const answers = listeningLesson.questions.map((question) => Object.fromEntries(
    question.questions.map((subquestion, index) => [String(index), subquestion.correctAnswer]),
  ));
  const completion = buildLessonCompletion(listeningLesson, answers);

  assert.ok(listeningLesson.questions.every((question, index) => (
    isQuestionAnswerCorrect(question, answers[index])
  )));
  assert.equal(completion.correctAnswers, listeningLesson.questions.length);
  assert.ok(completion.wordResults.every((result) => result.correct));
  assert.equal(isQuestionAnswerCorrect({ type: 'write-response', answer: 'Ich lerne Deutsch' }, ' ich lerne deutsch '), true);
  const listeningQuestion = {
    type: 'listening',
    questions: [
      { correctAnswer: 'Thomas' },
      { correctAnswer: 'De España' },
    ],
  };
  const completeListeningAnswer = Object.fromEntries(
    listeningQuestion.questions.map((subquestion, index) => [String(index), subquestion.correctAnswer]),
  );
  const incompleteListeningAnswer = { ...completeListeningAnswer };
  delete incompleteListeningAnswer[String(listeningQuestion.questions.length - 1)];
  assert.equal(isQuestionAnswerCorrect(listeningQuestion, completeListeningAnswer), true);
  assert.equal(isQuestionAnswerCorrect(listeningQuestion, incompleteListeningAnswer), false);
  assert.equal(isQuestionAnswerCorrect(listeningQuestion, 'legacy-single-answer'), false);
  assert.equal(isQuestionAnswerCorrect({ type: 'multiple-choice', answer: 'Haus' }, ''), false);
  const supportedTypes = new Set(lessons.flatMap((lesson) => lesson.questions.map((question) => (
    question.type || 'multiple-choice'
  ))));
  assert.deepEqual(
    [...supportedTypes].sort(),
    ['dictation', 'fill-blanks', 'listening', 'multiple-choice', 'word-order', 'write-response'].sort(),
  );
  assert.ok(lessons.flatMap((lesson) => lesson.questions).every((question) => (
    question.type === 'listening'
      ? isQuestionAnswerCorrect(question, Object.fromEntries(question.questions.map((item, index) => [String(index), item.correctAnswer])))
      : isQuestionAnswerCorrect(question, question.answer)
  )));
});

test('cada ejercicio explica el significado de su respuesta dentro del contexto y sin mostrar la pista', () => {
  const questions = lessons.flatMap((lesson) => lesson.questions);
  const feedback = questions.map((question) => getCorrectAnswerFeedback(question));

  assert.equal(feedback.length, questions.length);
  assert.ok(feedback.every((message, index) => (
    message.startsWith('¡Correcto!')
    && !message.includes(questions[index].hint)
    && message.length > 45
  )));
  assert.equal(new Set(feedback).size, feedback.length);

  const vocabularyFeedback = getCorrectAnswerFeedback(vocabularyLesson.questions[0]);
  assert.match(vocabularyFeedback, /Haus/);
  assert.match(vocabularyFeedback, /casa/);
  assert.match(vocabularyFeedback, /¿Cómo se dice/);

  const listeningFeedback = getCorrectAnswerFeedback(listeningLesson.questions[0]);
  assert.match(listeningFeedback, /Thomas/);
  assert.match(listeningFeedback, /heißen/);
  assert.match(listeningFeedback, /¿Cómo se llama la persona/);
});

test('las palabras falladas se guardan para repasar y se retiran al responderlas correctamente', () => {
  const question = vocabularyLesson.questions[1];
  const savedFailures = updateFailedWords({}, question, false, referenceDate);
  const reviewLesson = getFailedWordsReviewLesson(savedFailures);

  assert.equal(Object.keys(savedFailures).length, 1);
  assert.equal(savedFailures.buch.term, 'Buch');
  assert.equal(savedFailures.buch.lastFailedAt, referenceDate.toISOString());
  assert.equal(reviewLesson.activityId, 'failed-words-review');
  assert.equal(reviewLesson.questions[0].vocabulary.term, 'Buch');
  assert.equal(reviewLesson.questions[0].id.startsWith('failed-review-'), true);

  const corrected = updateFailedWords(savedFailures, question, true, referenceDate);
  assert.deepEqual(corrected, {});
  assert.equal(getFailedWordsReviewLesson(corrected), null);
});

test('repetir una palabra acumula intentos y actualiza su última fecha', () => {
  const firstAttempt = recordActivity(emptyUser, {
    wordResults: [{ term: 'Haus', translation: 'casa', correct: false, hintUsed: true }],
  }, referenceDate);
  const nextDate = new Date(2026, 9, 15, 12, 0, 0);
  const secondAttempt = recordActivity(firstAttempt, {
    wordResults: [{ term: 'haus', translation: 'casa', correct: true, hintUsed: false }],
  }, nextDate);

  assert.deepEqual(secondAttempt.wordProgress.haus, {
    term: 'Haus',
    translation: 'casa',
    correctAnswers: 1,
    mistakes: 1,
    hints: 1,
    lastPracticedAt: nextDate.toISOString(),
    reviewStreak: 1,
    intervalMinutes: 24 * 60,
    nextReviewAt: new Date(nextDate.getTime() + 24 * 60 * 60 * 1000).toISOString(),
  });
});

test('los errores y las pistas programan repasos más próximos que los aciertos sólidos', () => {
  const difficult = calculateNextReview({}, { correct: false }, referenceDate);
  const hinted = calculateNextReview({}, { correct: true, hintUsed: true }, referenceDate);
  const mastered = calculateNextReview({ reviewStreak: 2 }, { correct: true }, referenceDate);

  assert.equal(difficult.intervalMinutes, 10);
  assert.equal(hinted.intervalMinutes, 240);
  assert.equal(mastered.intervalMinutes, 7 * 24 * 60);
  assert.equal(new Date(difficult.nextReviewAt).getTime() - referenceDate.getTime(), 10 * 60 * 1000);
});

test('el repaso elige primero las palabras difíciles que ya vencieron', () => {
  const wordProgress = {
    haus: {
      term: 'Haus', correctAnswers: 4, mistakes: 0, hints: 0,
      lastPracticedAt: referenceDate.toISOString(), nextReviewAt: new Date(referenceDate.getTime() - 1000).toISOString(),
    },
    buch: {
      term: 'Buch', correctAnswers: 1, mistakes: 3, hints: 2,
      lastPracticedAt: referenceDate.toISOString(), nextReviewAt: new Date(referenceDate.getTime() - 1000).toISOString(),
    },
    morgen: {
      term: 'Guten Morgen', correctAnswers: 0, mistakes: 1, hints: 0,
      lastPracticedAt: referenceDate.toISOString(), nextReviewAt: new Date(referenceDate.getTime() + 60000).toISOString(),
    },
  };
  const dueWords = getDueWords(wordProgress, referenceDate);
  const reviewLesson = getSpacedReviewLesson(wordProgress, referenceDate);

  assert.deepEqual(dueWords.map((word) => word.term), ['Buch', 'Haus']);
  assert.deepEqual(reviewLesson.questions.map((question) => question.vocabulary.term), ['Buch', 'Haus']);
  assert.equal(reviewLesson.activityId, 'spaced-review');
});

test('el repaso prioriza las palabras cuyo momento recomendado pasó hace más tiempo', () => {
  const wordProgress = {
    older: {
      term: 'älter', correctAnswers: 4, mistakes: 0, hints: 0,
      lastPracticedAt: new Date(referenceDate.getTime() - 14 * 24 * 60 * 60 * 1000).toISOString(),
      nextReviewAt: new Date(referenceDate.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    },
    recent: {
      term: 'neu', correctAnswers: 0, mistakes: 4, hints: 2,
      lastPracticedAt: new Date(referenceDate.getTime() - 60 * 60 * 1000).toISOString(),
      nextReviewAt: new Date(referenceDate.getTime() - 60 * 1000).toISOString(),
    },
  };

  assert.deepEqual(getDueWords(wordProgress, referenceDate).map((word) => word.term), ['älter', 'neu']);
});

test('la evaluación inicial recomienda A1 o A2 según las respuestas correctas', () => {
  const beginner = evaluatePlacement(['Casa', 'incorrecta', 'incorrecta'], referenceDate);
  const readyForA2 = evaluatePlacement(PLACEMENT_QUESTIONS.map((question) => question.answer), referenceDate);
  const skipped = skipPlacementAssessment(referenceDate);

  assert.equal(beginner.recommendedLevel, 'A1');
  assert.equal(beginner.correctAnswers, 1);
  assert.equal(readyForA2.recommendedLevel, 'A2');
  assert.equal(readyForA2.correctAnswers, PLACEMENT_QUESTIONS.length);
  assert.equal(skipped.recommendedLevel, 'A1');
  assert.equal(skipped.source, 'self-selected');
});

test('la ruta desbloquea lecciones en orden y respeta el nivel recomendado', () => {
  const initialA1Path = getLearningPath([], { recommendedLevel: 'A1' });
  const a1Ids = LEARNING_LEVELS[0].activityIds;
  const completedA1Sessions = a1Ids.map((activityId) => ({ activityId }));
  const advancedPath = getLearningPath([], { recommendedLevel: 'A2' });
  const unlockedA2Path = getLearningPath(completedA1Sessions, { recommendedLevel: 'A1' });

  assert.equal(initialA1Path.nextLesson.id, a1Ids[0]);
  assert.equal(initialA1Path.levels[1].status, 'locked');
  assert.equal(advancedPath.nextLesson.levelCode, 'A2');
  assert.equal(advancedPath.levels[0].status, 'review');
  assert.equal(unlockedA2Path.nextLesson.id, LEARNING_LEVELS[1].activityIds[0]);
  assert.equal(unlockedA2Path.levels[1].status, 'available');
  const b1Path = getLearningPath([], { recommendedLevel: 'B1' });
  const completedB1Sessions = LEARNING_LEVELS[2].activityIds.map((activityId) => ({ activityId }));
  const unlockedB2Path = getLearningPath(completedB1Sessions, { recommendedLevel: 'B1' });
  assert.equal(b1Path.nextLesson.levelCode, 'B1');
  assert.equal(b1Path.levels[1].status, 'review');
  assert.equal(b1Path.levels[3].status, 'locked');
  assert.equal(unlockedB2Path.nextLesson.id, LEARNING_LEVELS[3].activityIds[0]);
  assert.equal(unlockedB2Path.levels[3].status, 'available');
});

test('la ruta agrupa IDs únicos que existen en el catálogo', () => {
  const activityIds = LEARNING_LEVELS.flatMap((level) => level.activityIds);
  assert.equal(new Set(activityIds).size, activityIds.length);
  const catalogIds = new Set(activities.map((activity) => activity.id));
  assert.ok(activityIds.every((activityId) => catalogIds.has(activityId)));
});

test('el progreso semanal y la racha se derivan de fechas de sesiones', () => {
  const yesterday = new Date(2026, 9, 13, 12, 0, 0).toISOString();
  const today = referenceDate.toISOString();
  const sessions = [
    { completedAt: yesterday, durationSeconds: 480, totalQuestions: 4, correctAnswers: 3, learnedWords: [{ term: 'Haus' }] },
    { completedAt: today, durationSeconds: 300, totalQuestions: 3, correctAnswers: 2, learnedWords: [{ term: 'Buch' }] },
  ];
  const metrics = deriveProgress({ ...emptyUser, sessions }, referenceDate);
  const week = getWeeklyActivity(sessions, referenceDate);

  assert.equal(metrics.studiedMinutes, 13);
  assert.equal(metrics.studiedSeconds, 780);
  assert.equal(metrics.todayMinutes, 5);
  assert.equal(metrics.totalSessions, 2);
  assert.equal(metrics.totalQuestions, 7);
  assert.equal(metrics.correctAnswers, 5);
  assert.equal(metrics.accuracy, 71);
  assert.equal(metrics.learnedWords, 2);
  assert.equal(metrics.streak, 2);
  assert.equal(week.length, 7);
  assert.equal(week[1].seconds, 480);
  assert.equal(week[1].sessions, 1);
  assert.equal(week[2].seconds, 300);
});

test('las sesiones antiguas sin tiempo medido no suman minutos estimados', () => {
  const sessions = [{
    completedAt: referenceDate.toISOString(),
    durationMinutes: vocabularyLesson.durationMinutes,
    totalQuestions: 3,
    correctAnswers: 2,
  }];
  const metrics = deriveProgress({ ...emptyUser, sessions }, referenceDate);
  const week = getWeeklyActivity(sessions, referenceDate);

  assert.equal(metrics.studiedSeconds, 0);
  assert.equal(metrics.todaySeconds, 0);
  assert.equal(metrics.totalSessions, 1);
  assert.equal(metrics.accuracy, 67);
  assert.equal(week[2].seconds, 0);
  assert.equal(week[2].sessions, 1);
});

test('las metas diarias se comprueban con el tiempo real acumulado por día', () => {
  const anotherDay = new Date(2026, 9, 15, 12, 0, 0).toISOString();
  const sessions = [
    { completedAt: referenceDate.toISOString(), durationSeconds: 120, dailyGoalMinutes: 5 },
    { completedAt: referenceDate.toISOString(), durationSeconds: 180, dailyGoalMinutes: 5 },
    { completedAt: anotherDay, durationSeconds: 299, dailyGoalMinutes: 5 },
  ];
  const metrics = deriveProgress({ ...emptyUser, sessions }, referenceDate);

  assert.equal(metrics.goalDaysReached, 1);
  assert.equal(metrics.goalDaysTracked, 2);
});

test('la experiencia reconoce práctica completada, tiempo dedicado y aciertos', () => {
  const sessions = [
    { completedAt: referenceDate.toISOString(), correctAnswers: 3 },
    { completedAt: referenceDate.toISOString(), correctAnswers: 7 },
  ];
  const experience = getExperience(sessions);

  assert.equal(getExperience([]).xp, 0);
  assert.equal(experience.xp, 140);
  assert.equal(experience.level, 2);
  assert.equal(experience.progressToNextLevel, 40);
  assert.equal(experience.completedSessions, 2);
  assert.equal(getExperience([{
    completedAt: referenceDate.toISOString(),
    correctAnswers: 0,
    durationSeconds: 300,
  }]).xp, 25);
});

test('los retos semanales reconocen días, prácticas, tiempo y palabras distintas', () => {
  const sessions = [
    {
      completedAt: new Date(2026, 9, 12, 12).toISOString(),
      correctAnswers: 0,
      durationSeconds: 600,
      learnedWords: [{ term: 'Haus' }, { term: 'Buch' }],
    },
    {
      completedAt: new Date(2026, 9, 14, 12).toISOString(),
      correctAnswers: 0,
      durationSeconds: 300,
      learnedWords: [{ term: 'haus' }, { term: 'Morgen' }, { term: 'Brot' }],
    },
    {
      completedAt: new Date(2026, 9, 11, 12).toISOString(),
      correctAnswers: 0,
      durationSeconds: 600,
      learnedWords: [{ term: 'Wasser' }],
    },
  ];
  const challenges = getWeeklyChallenges(sessions, referenceDate);

  assert.deepEqual(challenges.map(({ id, progress, completed }) => ({ id, progress, completed })), [
    { id: 'practice-days', progress: 2, completed: false },
    { id: 'completed-sessions', progress: 2, completed: false },
    { id: 'practice-time', progress: 15, completed: true },
    { id: 'new-words', progress: 4, completed: false },
  ]);
});

test('los avisos de celebración aparecen al desbloquear retos o insignias, no en cada visita', () => {
  const previousSessions = [
    { completedAt: new Date(2026, 9, 12, 12).toISOString(), durationSeconds: 600, learnedWords: [{ term: 'Haus' }] },
    { completedAt: new Date(2026, 9, 14, 12).toISOString(), durationSeconds: 300, learnedWords: [{ term: 'Buch' }] },
  ];
  const currentSessions = [
    ...previousSessions,
    { completedAt: new Date(2026, 9, 16, 12).toISOString(), durationSeconds: 60, learnedWords: [{ term: 'Brot' }] },
  ];
  const notices = getNewlyUnlockedAchievements(previousSessions, currentSessions, referenceDate);
  const noticeIds = notices.map((notice) => notice.id);
  const firstSessionNotices = getNewlyUnlockedAchievements([], previousSessions, referenceDate).map((notice) => notice.id);

  assert.ok(firstSessionNotices.includes('badge-first-session'));
  assert.ok(noticeIds.includes('challenge-completed-sessions'));
  assert.ok(noticeIds.includes('challenge-practice-days'));
  assert.ok(!noticeIds.includes('challenge-practice-time'));
  assert.deepEqual(getNewlyUnlockedAchievements(currentSessions, currentSessions, referenceDate), []);
});

test('las insignias se obtienen por logros históricos', () => {
  const sessions = [
    { completedAt: new Date(2026, 9, 12, 12).toISOString(), correctAnswers: 3, totalQuestions: 3, learnedWords: [{ term: 'Haus' }, { term: 'Buch' }] },
    { completedAt: new Date(2026, 9, 13, 12).toISOString(), correctAnswers: 2, totalQuestions: 3, learnedWords: [{ term: 'Morgen' }] },
    { completedAt: new Date(2026, 9, 14, 12).toISOString(), correctAnswers: 1, totalQuestions: 2, learnedWords: [{ term: 'Wasser' }] },
  ];
  const badges = getAchievements(sessions);

  assert.equal(badges.find((badge) => badge.id === 'first-session').earned, true);
  assert.equal(badges.find((badge) => badge.id === 'perfect-session').earned, true);
  assert.equal(badges.find((badge) => badge.id === 'three-day-streak').earned, true);
  assert.equal(badges.find((badge) => badge.id === 'ten-sessions').earned, false);
});

test('el resumen limita aciertos y maneja sesiones sin preguntas', () => {
  assert.deepEqual(calculateSessionSummary(2, 3), {
    correctAnswers: 2,
    totalQuestions: 3,
    percentage: 67,
  });
  assert.deepEqual(calculateSessionSummary(5, 0), {
    correctAnswers: 0,
    totalQuestions: 0,
    percentage: 0,
  });
});

test('reiniciar progreso conserva perfil/meta y borra las sesiones', () => {
  const user = {
    ...emptyUser,
    activeLessonProgress: { activityId: 'vocabulary', questionIndex: 1 },
    failedWords: { buch: { term: 'Buch' } },
    learningProgress: {
      readings: { 'reading-a1-first-day': { completed: true } },
      theory: { 'theory-foundations': { completedLessonIds: ['alphabet-pronunciation'] } },
      pronunciation: { 'alphabet-pronunciation-example-1': { playCount: 3 } },
    },
    totalLearningDays: 7,
    learningDayKeys: ['2026-10-12', '2026-10-13', '2026-10-14'],
    longestStreak: 3,
    mascot: {
      unlockedAccessoryIds: ['scarf', 'glasses'],
      selectedAccessories: { neck: 'scarf', eyes: 'glasses' },
      newlyUnlockedAccessoryIds: ['glasses'],
    },
    name: 'Mariana',
    sessions: [{ completedAt: referenceDate.toISOString(), durationSeconds: 300, learnedWords: [] }],
    wordProgress: { haus: { correctAnswers: 2 } },
    todayMinutes: 5,
    studiedMinutes: 5,
    learnedWords: 0,
    streak: 1,
  };
  const reset = resetProgress(user);

  assert.equal(reset.name, 'Mariana');
  assert.equal(reset.dailyGoal, 10);
  assert.deepEqual(reset.sessions, []);
  assert.deepEqual(reset.wordProgress, {});
  assert.deepEqual(reset.failedWords, {});
  assert.deepEqual(reset.learningProgress, { readings: {}, theory: {}, pronunciation: {} });
  assert.equal(reset.totalLearningDays, 7);
  assert.equal(reset.longestStreak, 3);
  assert.deepEqual(reset.mascot.unlockedAccessoryIds, ['scarf', 'glasses']);
  assert.deepEqual(reset.mascot.selectedAccessories, { neck: 'scarf', eyes: 'glasses' });
  assert.equal(reset.activeLessonProgress, null);
  assert.equal(reset.studiedSeconds, 0);
  assert.equal(reset.todaySeconds, 0);
  assert.equal(reset.totalSessions, 0);
  assert.equal(reset.goalDaysReached, 0);
  assert.equal(reset.goalDaysTracked, 0);
  assert.equal(reset.todayMinutes, 0);
  assert.equal(reset.studiedMinutes, 0);
  assert.equal(reset.learnedWords, 0);
  assert.equal(reset.streak, 0);
});
