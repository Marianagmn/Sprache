import React, { useState, useRef, useEffect } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { chatWithAiTutor, generateAiExercise } from '../services/aiService';
import GermanAudioButton from '../components/learning/GermanAudioButton';
import ExerciseRenderer from '../components/learning/ExerciseRenderer';
import { isQuestionAnswerCorrect } from '../services/lessonProgressService';
import { colors, elevation, radii, typography } from '../theme';

export default function AiTutorScreen({ navigation }) {
  const { user } = useApp();
  const userLevel = (user?.level || 'A1').replace(/Nivel\s+/i, '');
  const [selectedLevel, setSelectedLevel] = useState(userLevel);

  const [messages, setMessages] = useState([
    {
      id: 'init-1',
      sender: 'tutor',
      text: '¡Hallo! Soy tu KI-Tutor de alemán. Puedes conversar conmigo en alemán, hacerme preguntas sobre gramática o pedirme ejercicios interactivos.',
      suggestions: ['Salúdame en alemán', 'Explícame el acusativo', 'Generar un ejercicio interactivo'],
    },
  ]);

  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeExercise, setActiveExercise] = useState(null);
  const [exerciseResult, setExerciseResult] = useState(null);

  const scrollViewRef = useRef(null);

  useEffect(() => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, [messages, activeExercise, exerciseResult]);

  const handleSend = async (textToSend) => {
    const text = (textToSend || inputText).trim();
    if (!text || isLoading) return;

    const userMsg = { id: `u-${Date.now()}`, sender: 'user', text };
    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setIsLoading(true);

    try {
      // Si el usuario pide un ejercicio
      if (text.toLowerCase().includes('ejercicio') || text.toLowerCase().includes('übung')) {
        const exercise = await generateAiExercise({ level: selectedLevel });
        setActiveExercise(exercise);
        setExerciseResult(null);
        setMessages((prev) => [
          ...prev,
          {
            id: `t-${Date.now()}`,
            sender: 'tutor',
            text: `Aquí tienes un ejercicio interactivo de nivel ${selectedLevel}. ¡Intenta resolverlo abajo!`,
            suggestions: ['Dame una pista', 'Explícame la regla', 'Generar otro ejercicio'],
          },
        ]);
      } else {
        const response = await chatWithAiTutor({ message: text, level: selectedLevel });
        setMessages((prev) => [
          ...prev,
          {
            id: `t-${Date.now()}`,
            sender: 'tutor',
            text: response.reply,
            suggestions: response.suggestions || [],
            grammarTip: response.grammarTip,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `t-${Date.now()}`,
          sender: 'tutor',
          text: 'Entschuldigung! Tuve un inconveniente al procesar tu mensaje. Inténtalo de nuevo.',
          suggestions: ['Salúdame de nuevo', 'Generar ejercicio'],
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleExerciseCheck = (userAnswer) => {
    if (!activeExercise) return;
    const isCorrect = isQuestionAnswerCorrect(activeExercise, userAnswer);
    setExerciseResult({
      isCorrect,
      message: isCorrect
        ? '¡Excelente! Respuesta totalmente correcta. 🎉'
        : `Casi. La respuesta correcta es: ${activeExercise.answer}`,
      explanation: activeExercise.explanation,
    });
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <Ionicons name="arrow-back" size={24} color={colors.black} />
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>Sprache KI-Tutor</Text>
          <Text style={styles.headerSubtitle}>Tutor conversacional y generador IA</Text>
        </View>
        <View style={styles.levelSelector}>
          {['A1', 'A2', 'B1', 'B2'].map((lvl) => (
            <TouchableOpacity
              key={lvl}
              style={[styles.levelChip, selectedLevel === lvl && styles.levelChipActive]}
              onPress={() => setSelectedLevel(lvl)}
              accessibilityRole="button"
              accessibilityLabel={`Nivel ${lvl}`}
            >
              <Text style={[styles.levelChipText, selectedLevel === lvl && styles.levelChipTextActive]}>
                {lvl}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Messages */}
      <KeyboardAvoidingView
        style={styles.chatArea}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.messagesContainer}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((msg) => (
            <View
              key={msg.id}
              style={[
                styles.messageBubble,
                msg.sender === 'user' ? styles.userBubble : styles.tutorBubble,
              ]}
            >
              <Text
                style={[
                  styles.messageText,
                  msg.sender === 'user' ? styles.userText : styles.tutorText,
                ]}
              >
                {msg.text}
              </Text>

              {msg.sender === 'tutor' && (
                <View style={styles.audioWrapper}>
                  <GermanAudioButton text={msg.text} compact label="Escuchar alemán" />
                </View>
              )}

              {msg.grammarTip && (
                <View style={styles.tipBox}>
                  <Ionicons name="bulb-outline" size={16} color={colors.goldDark || '#b8860b'} />
                  <Text style={styles.tipText}>{msg.grammarTip}</Text>
                </View>
              )}

              {msg.suggestions && msg.suggestions.length > 0 && (
                <View style={styles.suggestionsContainer}>
                  {msg.suggestions.map((sug, i) => (
                    <TouchableOpacity
                      key={i}
                      style={styles.suggestionChip}
                      onPress={() => handleSend(sug)}
                    >
                      <Text style={styles.suggestionText}>{sug}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          ))}

          {/* Active Exercise Card */}
          {activeExercise && (
            <View style={styles.exerciseCard}>
              <View style={styles.exerciseHeader}>
                <Ionicons name="school-outline" size={20} color={colors.black} />
                <Text style={styles.exerciseTitle}>Ejercicio IA · Nivel {activeExercise.level}</Text>
              </View>

              <ExerciseRenderer
                question={activeExercise}
                onAnswerChange={(ans) => {
                  if (!exerciseResult) handleExerciseCheck(ans);
                }}
              />

              {exerciseResult && (
                <View
                  style={[
                    styles.resultBox,
                    exerciseResult.isCorrect ? styles.resultCorrect : styles.resultIncorrect,
                  ]}
                >
                  <Text style={styles.resultText}>{exerciseResult.message}</Text>
                  {exerciseResult.explanation && (
                    <Text style={styles.resultExplanation}>{exerciseResult.explanation}</Text>
                  )}
                  <TouchableOpacity
                    style={styles.newExerciseBtn}
                    onPress={() => handleSend('Generar otro ejercicio')}
                  >
                    <Text style={styles.newExerciseBtnText}>Generar otro ejercicio</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {isLoading && (
            <View style={styles.loadingBubble}>
              <Text style={styles.loadingText}>El tutor está pensando...</Text>
            </View>
          )}
        </ScrollView>

        {/* Input Bar */}
        <View style={styles.inputBar}>
          <TextInput
            style={styles.textInput}
            value={inputText}
            onChangeText={setInputText}
            placeholder="Escribe en alemán o español..."
            placeholderTextColor={colors.muted}
            onSubmitEditing={() => handleSend()}
            returnKeyType="send"
          />
          <TouchableOpacity
            style={[styles.sendButton, !inputText.trim() && styles.sendButtonDisabled]}
            onPress={() => handleSend()}
            disabled={!inputText.trim() || isLoading}
          >
            <Ionicons name="send" size={20} color={colors.white || '#ffffff'} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: { padding: 4, marginRight: 8 },
  headerInfo: { flex: 1 },
  headerTitle: { fontSize: typography.title, fontWeight: typography.heavy, color: colors.black },
  headerSubtitle: { fontSize: typography.caption, color: colors.muted },
  levelSelector: { flexDirection: 'row', gap: 4 },
  levelChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.sm,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  levelChipActive: { backgroundColor: colors.black, borderColor: colors.black },
  levelChipText: { fontSize: 11, fontWeight: typography.bold, color: colors.text },
  levelChipTextActive: { color: colors.white || '#ffffff' },
  chatArea: { flex: 1 },
  messagesContainer: { padding: 16, paddingBottom: 32 },
  messageBubble: {
    maxWidth: '85%',
    borderRadius: radii.lg,
    padding: 14,
    marginBottom: 14,
    ...elevation.card,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: colors.gold || '#e6b800',
    borderBottomRightRadius: radii.xs,
  },
  tutorBubble: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderBottomLeftRadius: radii.xs,
  },
  messageText: { fontSize: typography.body, lineHeight: 22 },
  userText: { color: colors.black, fontWeight: typography.medium },
  tutorText: { color: colors.text },
  audioWrapper: { marginTop: 8 },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.goldSoft,
    padding: 8,
    borderRadius: radii.md,
    marginTop: 8,
  },
  tipText: { fontSize: typography.caption, color: colors.text, flex: 1 },
  suggestionsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  suggestionChip: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  suggestionText: { fontSize: typography.small, color: colors.black, fontWeight: typography.medium },
  exerciseCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: 16,
    marginVertical: 12,
    borderWidth: 1,
    borderColor: colors.gold,
    ...elevation.card,
  },
  exerciseHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  exerciseTitle: { fontSize: typography.title, fontWeight: typography.bold, color: colors.black },
  resultBox: { padding: 12, borderRadius: radii.md, marginTop: 12 },
  resultCorrect: { backgroundColor: colors.successSoft },
  resultIncorrect: { backgroundColor: colors.redSoft },
  resultText: { fontSize: typography.body, fontWeight: typography.bold, color: colors.black },
  resultExplanation: { fontSize: typography.small, color: colors.text, marginTop: 4 },
  newExerciseBtn: {
    alignSelf: 'flex-start',
    backgroundColor: colors.black,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    marginTop: 8,
  },
  newExerciseBtnText: { color: colors.white || '#ffffff', fontSize: typography.small, fontWeight: typography.bold },
  loadingBubble: { alignSelf: 'flex-start', padding: 10 },
  loadingText: { fontStyle: 'italic', color: colors.muted, fontSize: typography.small },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  textInput: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radii.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: typography.body,
    color: colors.text,
    marginRight: 8,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: { opacity: 0.4 },
});
