/**
 * Registro de tipos de ejercicio. Cada tipo declara de dónde sale la respuesta del usuario, cuándo
 * está lista para comprobarse y cómo se corrige. Añadir un formato nuevo es registrar su
 * definición aquí (y su componente en `components/learning/ExerciseRenderer.js`): ni la pantalla de
 * lección ni el cálculo de resultados necesitan cambios.
 *
 * La corrección debe coincidir con `backend-to-ktor/.../AnswerEvaluation.kt`; ambos lados se
 * prueban con `backend-to-ktor/src/test/resources/answer-normalization-cases.json`.
 */

const TRANSLITERATIONS = [['ä', 'ae'], ['ö', 'oe'], ['ü', 'ue'], ['ß', 'ss']];

export function collapseSpaces(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

/**
 * Texto escrito por el usuario: no importan mayúsculas, espacios sobrantes, la puntuación final,
 * el tipo de apóstrofo ni escribir ä/ö/ü/ß como ae/oe/ue/ss (teclados sin esas letras).
 */
export function normalizeTypedAnswer(value) {
  let text = String(value ?? '').normalize('NFC').replace(/[’‘`´]/g, "'").toLowerCase();
  text = collapseSpaces(text).replace(/[.!?¡¿,;:]+$/, '').trim();
  TRANSLITERATIONS.forEach(([letter, replacement]) => {
    text = text.split(letter).join(replacement);
  });
  return text;
}

const isText = (value) => typeof value === 'string';

const typedText = {
  input: 'text',
  isReady: (answer) => isText(answer) && answer.trim().length > 0,
  isCorrect: (question, answer) => (
    isText(answer) && isText(question.answer)
    && normalizeTypedAnswer(answer).length > 0
    && normalizeTypedAnswer(answer) === normalizeTypedAnswer(question.answer)
  ),
};

const registry = new Map();

/**
 * @param {string} type identificador usado en `question.type`
 * @param {{ input: 'choice'|'text'|'words'|'choices', hasAudio?: boolean, revealsWord?: boolean,
 *   isReady: (answer: any, question: object) => boolean,
 *   isCorrect: (question: object, answer: any) => boolean }} definition
 */
export function registerExerciseType(type, definition) {
  if (!type || typeof definition?.isCorrect !== 'function' || typeof definition?.isReady !== 'function') {
    throw new Error('Un tipo de ejercicio necesita identificador, isReady e isCorrect.');
  }
  if (!['choice', 'text', 'words', 'choices'].includes(definition.input)) {
    throw new Error('input debe ser choice, text, words o choices.');
  }
  registry.set(type, { hasAudio: false, revealsWord: true, ...definition, type });
}

export function getExerciseType(type) {
  return registry.get(type || 'multiple-choice') || registry.get('multiple-choice');
}

export function getExerciseTypeIds() {
  return [...registry.keys()];
}

registerExerciseType('multiple-choice', {
  input: 'choice',
  hasAudio: true,
  isReady: (answer) => isText(answer) && answer.length > 0,
  isCorrect: (question, answer) => isText(answer) && isText(question.answer) && answer === question.answer,
});

// En dictado y orden de palabras `question.word` es la propia respuesta: no se muestra en pantalla.
registerExerciseType('dictation', { ...typedText, hasAudio: true, revealsWord: false });
registerExerciseType('fill-blanks', typedText);
registerExerciseType('write-response', {
  ...typedText,
  isCorrect: (question, answer) => {
    if (!isText(answer) || !isText(question.answer)) return false;
    const normAnswer = normalizeTypedAnswer(answer);
    const normExpected = normalizeTypedAnswer(question.answer);
    if (!normAnswer || !normExpected) return false;
    return normAnswer === normExpected || normAnswer.startsWith(`${normExpected} `);
  },
});

registerExerciseType('word-order', {
  input: 'words',
  revealsWord: false,
  isReady: (answer) => isText(answer) && answer.trim().length > 0,
  isCorrect: (question, answer) => (
    isText(answer) && isText(question.answer) && collapseSpaces(answer) === collapseSpaces(question.answer)
  ),
});

registerExerciseType('listening', {
  input: 'choices',
  hasAudio: true,
  isReady: (answer, question) => {
    const subquestions = Array.isArray(question?.questions) ? question.questions : [];
    return subquestions.length > 0 && subquestions.every((_, index) => (
      isText(answer?.[String(index)]) && answer[String(index)].length > 0
    ));
  },
  isCorrect: (question, answer) => {
    const subquestions = Array.isArray(question.questions) ? question.questions : [];
    return subquestions.length > 0 && subquestions.every((subquestion, index) => (
      isText(answer?.[String(index)]) && answer[String(index)] === subquestion.correctAnswer
    ));
  },
});

/**
 * Baraja las fichas de un ejercicio de orden de forma estable (mismo orden en cada render y al
 * retomar la lección) y nunca las deja en el orden de la respuesta.
 */
export function shuffleWords(words = [], answer = '') {
  const list = [...words];
  if (list.length < 2) return list;
  let seed = [...list.join('|')].reduce((hash, char) => (hash * 31 + char.codePointAt(0)) >>> 0, 7);
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let index = list.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(next() * (index + 1));
    [list[index], list[swap]] = [list[swap], list[index]];
  }
  if (collapseSpaces(list.join(' ')) === collapseSpaces(answer) || list.every((word, index) => word === words[index])) {
    list.push(list.shift());
  }
  return list;
}

/** Respuesta actual del usuario según de dónde la toma el tipo de ejercicio. */
export function getCurrentAnswer(type, { selectedAnswer, textInputValue, orderedWords }) {
  const { input } = getExerciseType(type);
  if (input === 'text') return textInputValue;
  if (input === 'words') return (orderedWords || []).join(' ');
  return selectedAnswer;
}
