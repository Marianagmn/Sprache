import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { lessons } from '../data/lessons.js';
import {
  getCurrentAnswer,
  getExerciseType,
  getExerciseTypeIds,
  normalizeTypedAnswer,
  registerExerciseType,
  shuffleWords,
} from '../services/exerciseTypes.js';
import { buildLessonCompletion, isQuestionAnswerCorrect } from '../services/lessonProgressService.js';

const sharedCases = JSON.parse(readFileSync(
  new URL('../../backend-to-ktor/src/test/resources/answer-normalization-cases.json', import.meta.url),
  'utf8',
)).cases;

test('la corrección sigue la misma matriz de casos que el backend (RF-062–064)', () => {
  assert.ok(sharedCases.length >= 20);
  sharedCases.forEach((item) => {
    assert.equal(
      isQuestionAnswerCorrect({ type: item.type, answer: item.expected }, item.submitted),
      item.correct,
      `${item.type}: «${item.submitted}» frente a «${item.expected}» (${item.why})`,
    );
  });
  assert.equal(normalizeTypedAnswer('  GRÜẞE,  Österreich! '), 'gruesse, oesterreich');
  assert.equal(isQuestionAnswerCorrect({ type: 'dictation', answer: 'true' }, true), false);
  assert.equal(isQuestionAnswerCorrect(null, 'x'), false);
});

test('cada tipo de ejercicio del contenido está registrado y su clave se corrige a sí misma', () => {
  const registered = getExerciseTypeIds();
  const used = new Set();
  lessons.forEach((lesson) => lesson.questions.forEach((question) => {
    const type = question.type || 'multiple-choice';
    used.add(type);
    assert.ok(registered.includes(type), `${lesson.id}: tipo ${type} sin registrar`);
    const where = `${lesson.id}/${question.id || question.prompt}`;
    if (type === 'listening') {
      const key = Object.fromEntries(question.questions.map((sub, index) => [String(index), sub.correctAnswer]));
      assert.ok(isQuestionAnswerCorrect(question, key), `${where}: la clave de escucha no se acepta`);
      return;
    }
    assert.ok(typeof question.answer === 'string' && question.answer.trim(), `${where}: falta la respuesta`);
    assert.ok(isQuestionAnswerCorrect(question, question.answer), `${where}: la respuesta correcta no se acepta`);
    if (type === 'multiple-choice') {
      assert.ok(question.options.includes(question.answer), `${where}: la respuesta no está entre las opciones`);
      assert.equal(new Set(question.options).size, question.options.length, `${where}: opciones repetidas`);
    }
    if (type === 'word-order') {
      const tiles = [...question.words].sort().join(' ');
      assert.equal(tiles, question.answer.split(/\s+/).sort().join(' '), `${where}: las fichas no forman la respuesta`);
    }
  }));
  assert.deepEqual([...used].sort(), [...registered].sort());
});

test('la respuesta se toma de la fuente que declara cada tipo', () => {
  const state = { selectedAnswer: 'Haus', textInputValue: 'guten morgen', orderedWords: ['Ich', 'gehe'] };
  assert.equal(getCurrentAnswer('multiple-choice', state), 'Haus');
  assert.equal(getCurrentAnswer('dictation', state), 'guten morgen');
  assert.equal(getCurrentAnswer('word-order', state), 'Ich gehe');
  assert.equal(getExerciseType('dictation').isReady('   '), false);
  assert.equal(getExerciseType('listening').isReady({ 0: 'a' }, { questions: [{}, {}] }), false);
  assert.equal(getExerciseType('listening').isReady({ 0: 'a', 1: 'b' }, { questions: [{}, {}] }), true);
  assert.equal(getExerciseType('tipo-desconocido').type, 'multiple-choice');
});

test('un tipo de ejercicio nuevo funciona solo con registrarlo (RF-066)', () => {
  assert.throws(() => registerExerciseType('roto', { input: 'text' }), /isReady e isCorrect/);
  assert.throws(() => registerExerciseType('roto', { input: 'voz', isReady: () => true, isCorrect: () => true }), /input/);

  registerExerciseType('true-false', {
    input: 'choice',
    isReady: (answer) => answer === 'Verdadero' || answer === 'Falso',
    isCorrect: (question, answer) => answer === (question.statementIsTrue ? 'Verdadero' : 'Falso'),
  });
  const lesson = {
    id: 'lesson-true-false',
    activityId: 'activity-true-false',
    questions: [
      { type: 'true-false', prompt: '“Haus” significa casa.', statementIsTrue: true, vocabulary: { term: 'Haus', translation: 'casa' } },
      { type: 'true-false', prompt: '“Buch” significa mesa.', statementIsTrue: false },
      { type: 'dictation', answer: 'Guten Morgen' },
    ],
  };
  assert.equal(getCurrentAnswer('true-false', { selectedAnswer: 'Falso', textInputValue: 'x' }), 'Falso');
  assert.equal(getExerciseType('true-false').isReady('Quizá'), false);
  const completion = buildLessonCompletion(lesson, ['Verdadero', 'Verdadero', 'guten morgen!'], lesson.activityId, [], 30);
  assert.equal(completion.correctAnswers, 2);
  assert.equal(completion.totalQuestions, 3);
  assert.deepEqual(completion.learnedWords, [{ term: 'Haus', translation: 'casa' }]);
});

test('dictado y orden de palabras no enseñan la respuesta, y las fichas salen barajadas', () => {
  assert.equal(getExerciseType('dictation').revealsWord, false);
  assert.equal(getExerciseType('word-order').revealsWord, false);
  assert.equal(getExerciseType('fill-blanks').revealsWord, true);
  lessons.forEach((lesson) => lesson.questions.forEach((question) => {
    const type = question.type || 'multiple-choice';
    if (type === 'word-order') {
      const shuffled = shuffleWords(question.words, question.answer);
      assert.deepEqual([...shuffled].sort(), [...question.words].sort(), `${lesson.id}: se pierden fichas`);
      assert.notEqual(shuffled.join(' '), question.answer, `${lesson.id}: las fichas salen ya ordenadas`);
      assert.deepEqual(shuffled, shuffleWords(question.words, question.answer), 'El orden debe ser estable.');
    }
    if (getExerciseType(type).revealsWord && ['fill-blanks', 'write-response'].includes(type)) {
      assert.notEqual(normalizeTypedAnswer(question.word || ''), normalizeTypedAnswer(question.answer), `${lesson.id}: el enunciado es la respuesta`);
    }
  }));
  assert.deepEqual(shuffleWords(['solo']), ['solo']);
});
