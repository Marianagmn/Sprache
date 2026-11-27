import React from 'react';
import { StyleSheet, View } from 'react-native';
import AnswerOption from './AnswerOption';
import DictationInput from './DictationInput';
import FillBlanks from './FillBlanks';
import ListeningComprehension from './ListeningComprehension';
import WordOrder from './WordOrder';
import WriteResponse from './WriteResponse';
import { getExerciseType, shuffleWords } from '../../services/exerciseTypes';

/**
 * Componente visual de cada tipo de ejercicio. Todos reciben el mismo contexto, así que un tipo
 * nuevo solo necesita una entrada aquí y su definición en `services/exerciseTypes.js`.
 */
const RENDERERS = {
  'multiple-choice': ({ question, selectedAnswer, answered, isCorrect, answerFeedbackCorrect, onSelectAnswer }) => (
    <View style={styles.options}>
      {question.options.map((option) => (
        <AnswerOption
          key={option}
          label={option}
          selected={selectedAnswer === option}
          correct={answered && isCorrect && option === question.answer}
          incorrect={answerFeedbackCorrect === false && selectedAnswer === option}
          disabled={answered}
          onPress={() => onSelectAnswer(option)}
        />
      ))}
    </View>
  ),
  dictation: ({ textInputValue, onChangeText, answered, isCorrect }) => (
    <DictationInput
      value={textInputValue}
      onChangeText={onChangeText}
      placeholder="Escribe lo que escuchas..."
      answered={answered}
      isCorrect={isCorrect}
    />
  ),
  'fill-blanks': ({ question, textInputValue, onChangeText, answered, isCorrect }) => (
    <FillBlanks
      sentence={fillBlanksSentence(question)}
      blankIndex={question.blankIndex || 0}
      value={textInputValue}
      onChangeText={onChangeText}
      answered={answered}
      isCorrect={isCorrect}
    />
  ),
  'word-order': ({ question, orderedWords, onWordPress, onResetWords, answered, isCorrect }) => (
    <WordOrder
      words={shuffleWords(question.words, question.answer)}
      orderedWords={orderedWords}
      onWordPress={onWordPress}
      onReset={onResetWords}
      answered={answered}
      isCorrect={isCorrect}
    />
  ),
  'write-response': ({ question, textInputValue, onChangeText, answered, isCorrect }) => (
    <WriteResponse
      value={textInputValue}
      onChangeText={onChangeText}
      placeholder={question.placeholder || 'Escribe tu respuesta...'}
      answered={answered}
      isCorrect={isCorrect}
    />
  ),
  listening: ({ question, selectedAnswer, answered, isCorrect, answerFeedbackCorrect, onSelectAnswer }) => (
    <ListeningComprehension
      scenario={question.scenario}
      questions={question.questions}
      answered={answered}
      selectedAnswer={selectedAnswer}
      onSelectAnswer={(listeningQuestionIndex, answer) => onSelectAnswer(answer, listeningQuestionIndex)}
      isCorrect={isCorrect}
      answerFeedbackCorrect={answerFeedbackCorrect}
    />
  ),
};

// Los ejercicios generados pueden traer la frase solo dentro del enunciado («…___…»).
function fillBlanksSentence(question) {
  if (typeof question.sentence === 'string' && question.sentence) return question.sentence;
  const prompt = String(question.prompt || '');
  const quoted = prompt.match(/[«"“]([^»"”]*___[^»"”]*)[»"”]/);
  return quoted ? quoted[1] : prompt.includes('___') ? prompt : `${prompt} ___`;
}

export default function ExerciseRenderer(props) {
  const type = getExerciseType(props.question?.type).type;
  const render = RENDERERS[type] || RENDERERS['multiple-choice'];
  return render(props);
}

const styles = StyleSheet.create({
  options: { marginBottom: 4 },
});
