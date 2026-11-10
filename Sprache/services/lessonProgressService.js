export function calculateSessionSummary(correctAnswers, totalQuestions) {
  const safeTotal = Number.isFinite(totalQuestions) ? Math.max(0, Math.floor(totalQuestions)) : 0;
  const safeCorrect = Number.isFinite(correctAnswers)
    ? Math.min(safeTotal, Math.max(0, Math.floor(correctAnswers)))
    : 0;

  return {
    correctAnswers: safeCorrect,
    totalQuestions: safeTotal,
    percentage: safeTotal > 0 ? Math.round((safeCorrect / safeTotal) * 100) : 0,
  };
}

export function isQuestionAnswerCorrect(question, submittedAnswer) {
  if (!question) {
    return false;
  }

  if (question.type === 'listening') {
    const subquestions = Array.isArray(question.questions) ? question.questions : [];
    return subquestions.length > 0 && subquestions.every((subquestion, index) => (
      typeof submittedAnswer?.[String(index)] === 'string'
      && submittedAnswer[String(index)] === subquestion.correctAnswer
    ));
  }

  if (typeof submittedAnswer !== 'string') return false;
  const expectedAnswer = question.answer;

  if (typeof expectedAnswer !== 'string') {
    return false;
  }

  if (['dictation', 'fill-blanks', 'write-response'].includes(question.type)) {
    return submittedAnswer.trim().toLocaleLowerCase()
      === expectedAnswer.trim().toLocaleLowerCase();
  }

  return submittedAnswer === expectedAnswer;
}

export function getCorrectAnswerFeedback(question) {
  const answer = question?.type === 'listening'
    ? question.questions?.map((item) => item.correctAnswer).filter(Boolean).join(' · ')
    : question?.answer;

  if (!question || typeof answer !== 'string') {
    throw new Error('No se puede explicar una respuesta sin una pregunta y su respuesta correcta.');
  }

  if (typeof question.explanation === 'string' && question.explanation.trim()) {
    return `¡Correcto! ${question.explanation.trim()}`;
  }

  const term = question.vocabulary?.term || question.word || answer;
  const translation = question.vocabulary?.translation;
  const prompt = question.prompt?.trim() || 'la consigna';

  switch (question.type || 'multiple-choice') {
    case 'listening': {
      const audioContext = question.audioPhrase || question.scenario || prompt;
      const listeningQuestions = (question.questions || [])
        .map((item) => `«${item.text}»: «${item.correctAnswer}»`)
        .join('; ');
      return `¡Correcto! En «${audioContext}», las respuestas ${listeningQuestions} demuestran que comprendiste el escenario. «${term}» significa «${translation || term}».`;
    }
    case 'dictation':
      return `¡Correcto! «${answer}» significa «${translation || term}» y coincide con lo que se escucha en «${question.audioPhrase || prompt}».`;
    case 'fill-blanks': {
      const completedSentence = (question.sentence || prompt).replace('___', answer);
      return `¡Correcto! Al completar «${question.sentence || prompt}» con «${answer}», la frase queda «${completedSentence}». «${term}» significa «${translation || term}» en este contexto.`;
    }
    case 'word-order':
      return `¡Correcto! «${answer}» expresa «${translation || term}»; el orden de las palabras forma una frase alemana con sentido para «${prompt}».`;
    case 'write-response':
      return `¡Correcto! «${answer}» es una forma adecuada de iniciar tu respuesta a «${prompt}»: «${term}» significa «${translation || term}» y aporta la idea que pide la consigna.`;
    default: {
      if (/¿cómo se dice/i.test(prompt)) {
        return `¡Correcto! «${answer}» es la forma alemana de «${question.word || translation || term}» que pide «${prompt}»; «${term}» significa «${translation || question.word || term}».`;
      }
      if (/¿qué significa|¿qué quiere decir/i.test(prompt)) {
        return `¡Correcto! «${term}» significa «${answer}»; esta traducción responde a la pregunta sobre el sentido de la palabra.`;
      }
      if (/^completa/i.test(prompt)) {
        const completedPrompt = prompt.replace('___', answer);
        return `¡Correcto! «${answer}» completa «${prompt}» y forma «${completedPrompt}»; «${term}» significa «${translation || term}» en esa frase.`;
      }
      return `¡Correcto! «${answer}» responde a «${prompt}». «${term}» significa «${translation || term}» y es la palabra clave para entender ese contexto.`;
    }
  }
}

export function updateFailedWords(failedWords = {}, question, correct, now = new Date()) {
  const term = question?.vocabulary?.term || question?.word;
  if (typeof term !== 'string' || !term.trim()) {
    return failedWords;
  }

  const normalizedTerm = term.trim();
  const key = normalizedTerm.toLocaleLowerCase();
  const nextFailedWords = { ...failedWords };

  if (correct) {
    delete nextFailedWords[key];
    return nextFailedWords;
  }

  const previous = nextFailedWords[key] || {};
  nextFailedWords[key] = {
    term: normalizedTerm,
    translation: question.vocabulary?.translation || previous.translation || '',
    question: { ...question },
    mistakes: (previous.mistakes || 0) + 1,
    lastFailedAt: now.toISOString(),
  };

  return nextFailedWords;
}

export function buildLessonCompletion(
  lesson,
  submittedAnswers,
  activityId = lesson?.activityId,
  hintUsage = [],
  durationSeconds = 0,
) {
  const questions = Array.isArray(lesson?.questions) ? lesson.questions : [];
  const answers = Array.isArray(submittedAnswers) ? submittedAnswers : [];
  const usedHints = Array.isArray(hintUsage) ? hintUsage : [];
  const correctAnswers = questions.reduce(
    (total, question, index) => total + (isQuestionAnswerCorrect(question, answers[index]) ? 1 : 0),
    0,
  );
  const summary = calculateSessionSummary(correctAnswers, questions.length);
  const learnedWords = questions.reduce((words, question, index) => {
    if (isQuestionAnswerCorrect(question, answers[index]) && question.vocabulary?.term) {
      words.push(question.vocabulary);
    }
    return words;
  }, []);
  const wordResults = questions.reduce((results, question, index) => {
    const term = question.vocabulary?.term || question.word;
    if (typeof term === 'string' && term.trim()) {
      results.push({
        term: term.trim(),
        translation: question.vocabulary?.translation || '',
        correct: isQuestionAnswerCorrect(question, answers[index]),
        hintUsed: Boolean(usedHints[index]),
      });
    }
    return results;
  }, []);

  return {
    lessonId: lesson?.id,
    activityId,
    durationSeconds: Number.isFinite(durationSeconds) ? Math.max(0, Math.floor(durationSeconds)) : 0,
    answers,
    hintsUsed: usedHints.map(Boolean),
    learnedWords,
    wordResults,
    ...summary,
  };
}