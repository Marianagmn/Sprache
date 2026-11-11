import assert from 'node:assert/strict';
import test from 'node:test';
import { chatWithAiTutor, generateAiExercise, generateLocalAiReply, generateLocalExercise } from '../services/aiService.js';
import { isQuestionAnswerCorrect } from '../services/lessonProgressService.js';
import { getExerciseType } from '../services/exerciseTypes.js';

test('el tutor IA responde de acuerdo al nivel CEFR y provee sugerencias (RF-137–149)', async () => {
  const replyA1 = await chatWithAiTutor({ message: 'Hallo!', level: 'A1' });
  assert.ok(replyA1.reply.includes('Hallo!'));
  assert.ok(Array.isArray(replyA1.suggestions) && replyA1.suggestions.length > 0);
  assert.ok(replyA1.grammarTip);

  const replyB1 = await chatWithAiTutor({ message: 'Guten Tag!', level: 'B1' });
  assert.ok(replyB1.reply.includes('B1') || replyB1.reply.includes('Themen') || replyB1.reply.includes('diskutieren'));

  // Explicación de caso acusativo
  const grammar = await chatWithAiTutor({ message: '¿Cómo funciona el acusativo?', level: 'A1' });
  assert.match(grammar.reply, /acusativo|Akkusativ/i);
  assert.match(grammar.grammarTip, /den/);
});

test('el generador IA produce ejercicios válidos y evaluables para cada nivel (RF-137–149)', async () => {
  const levels = ['A1', 'A2', 'B1', 'B2'];
  for (const lvl of levels) {
    const ex = await generateAiExercise({ level: lvl });
    assert.ok(ex.id.startsWith('ai-ex-'));
    assert.ok(ex.prompt && ex.prompt.length > 0);
    assert.ok(ex.answer && ex.answer.length > 0);
    assert.equal(ex.level, lvl);

    // Debe ser un tipo registrado en el motor de ejercicios
    const typeDef = getExerciseType(ex.type);
    assert.ok(typeDef, `Tipo de ejercicio no registrado: ${ex.type}`);

    // La respuesta correcta debe ser evaluada como verdadera por el evaluador
    assert.ok(
      isQuestionAnswerCorrect(ex, ex.answer),
      `La respuesta correcta del ejercicio ${ex.id} debe ser validada positivamente`,
    );

    if (ex.type === 'multiple-choice') {
      assert.ok(ex.options.includes(ex.answer), 'Las opciones deben incluir la respuesta correcta');
    }
    if (ex.type === 'word-order') {
      assert.deepEqual(
        [...ex.words].sort(),
        ex.answer.split(' ').sort(),
        'Las fichas de palabras deben coincidir exactamente con la respuesta',
      );
    }
  }
});
