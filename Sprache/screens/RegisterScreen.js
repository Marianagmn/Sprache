import React, { useMemo, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AppButton from '../components/common/AppButton';
import AppInput from '../components/common/AppInput';
import BrandLogo from '../components/common/BrandLogo';
import { useApp } from '../context/AppContext';
import { evaluatePlacement, PLACEMENT_QUESTIONS, skipPlacementAssessment } from '../services/placementAssessmentService';
import { api, isRemoteApiConfigured } from '../services/apiService';
import { colors, elevation, radii, spacing, typography } from '../theme';

const steps = [
  { id: 'profile', title: 'Datos básicos', description: 'Cuéntanos quién eres' },
  { id: 'assessment', title: 'Una evaluación breve', description: 'Tres preguntas para sugerirte por dónde empezar' },
  { id: 'motivation', title: '¿Por qué aprendes?', description: 'Esto nos ayudará a personalizar tu camino' },
  { id: 'goal', title: 'Tu meta diaria', description: 'Define un ritmo realista y sostenible' },
];

const motivationOptions = [
  { value: 'Viajar', description: 'Quiero comunicarme al viajar' },
  { value: 'Trabajo', description: 'Me ayuda en mi carrera o negocio' },
  { value: 'Estudios', description: 'Necesito alemán para estudiar' },
  { value: 'Familia y personas', description: 'Quiero conectar con otras personas' },
  { value: 'Examen', description: 'Busco certificarme o aprobar un examen' },
];

const goalOptions = [
  { value: '5 min', description: 'Una práctica breve' },
  { value: '10 min', description: 'Un ritmo cómodo' },
  { value: '20 min', description: 'Un poco más de práctica' },
  { value: '30 min', description: 'Para dedicarle más tiempo' },
];

export default function RegisterScreen({ navigation }) {
  const { registerUser } = useApp();
  const [stepIndex, setStepIndex] = useState(0);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [assessmentAnswers, setAssessmentAnswers] = useState([]);
  const [placementAssessment, setPlacementAssessment] = useState(null);
  const [motivation, setMotivation] = useState('Viajar');
  const [time, setTime] = useState('10 min');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const currentStep = steps[stepIndex];
  const isLastStep = stepIndex === steps.length - 1;
  const progress = ((stepIndex + 1) / steps.length) * 100;

  const nameValid = name.trim().length >= 2;
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const passwordValid = password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
  const profileReady = nameValid && emailValid && passwordValid;

  const selectedMotivation = motivationOptions.find((option) => option.value === motivation) ?? motivationOptions[0];
  const selectedGoal = goalOptions.find((option) => option.value === time) ?? goalOptions[1];

  const stepSummary = useMemo(() => {
    if (stepIndex === 0) return name.trim() || 'Tu nombre';
    if (stepIndex === 1) return placementAssessment
      ? `Inicio sugerido: ${placementAssessment.recommendedLevel}`
      : '3 preguntas · menos de un minuto';
    if (stepIndex === 2) return selectedMotivation.value;
    return selectedGoal.value;
  }, [name, placementAssessment, selectedMotivation, selectedGoal, stepIndex]);

  const validateCurrentStep = () => {
    if (currentStep.id === 'profile') {
      if (!nameValid) {
        setError('Escribe al menos 2 caracteres para tu nombre.');
        return false;
      }

      if (!emailValid) {
        setError('Revisa el correo: debe tener un formato válido.');
        return false;
      }

      if (!passwordValid) {
        setError('La contraseña debe tener al menos 8 caracteres e incluir letras y números.');
        return false;
      }
    }

    if (currentStep.id === 'assessment' && PLACEMENT_QUESTIONS.some((_, index) => !assessmentAnswers[index])) {
      setError('Responde las tres preguntas o elige empezar desde A1.');
      return false;
    }

    if (currentStep.id === 'goal') {
      const goalMinutes = parseInt(time) || 0;
      if (goalMinutes < 1 || goalMinutes > 240) {
        setError('La meta debe estar entre 1 y 240 minutos.');
        return false;
      }
    }

    setError('');
    return true;
  };

  const handleNextStep = async () => {
    if (!validateCurrentStep()) return;

    if (!isLastStep) {
      if (currentStep.id === 'assessment') {
        if (isRemoteApiConfigured) {
          setLoading(true);
          try {
            const result = await api.post('/placement/evaluate', {
              answers: Object.fromEntries(
                PLACEMENT_QUESTIONS.map((question, index) => [question.id, assessmentAnswers[index] ?? null]),
              ),
            });
            setPlacementAssessment({
              recommendedLevel: result.recommendedLevel,
              correctAnswers: result.score,
              totalQuestions: result.total,
              assessedAt: new Date().toISOString(),
              source: 'assessment',
              version: 1,
            });
          } catch (assessmentError) {
            setError(assessmentError.message);
            return;
          } finally {
            setLoading(false);
          }
        } else {
          setPlacementAssessment(evaluatePlacement(assessmentAnswers));
        }
      }
      Keyboard.dismiss();
      setStepIndex((previous) => previous + 1);
      return;
    }

    handleRegister();
  };

  const handleRegister = async () => {
    setError('');
    setLoading(true);

    try {
      await registerUser({
        name,
        email,
        password,
        level: placementAssessment?.recommendedLevel || 'A1',
        placementAssessment: placementAssessment || skipPlacementAssessment(),
        motivation,
        dailyGoal: Number.parseInt(time, 10),
      });
    } catch (registerError) {
      setError(registerError.message);
    } finally {
      setLoading(false);
    }
  };

  const renderProfileFields = () => (
    <View>
      <Text style={styles.sectionTitle}>¿Cómo te llamas?</Text>
      <AppInput
        accessibilityLabel="Nombre"
        accessibilityHint="Escribe el nombre que aparecerá en tu perfil."
        placeholder="Ej. Mariana"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
      />
      {name.length > 0 && !nameValid && <Text style={styles.helper}>Escribe al menos 2 caracteres para tu nombre.</Text>}

      <Text style={styles.sectionTitle}>Correo electrónico</Text>
      <AppInput
        accessibilityLabel="Correo electrónico"
        accessibilityHint="Usaremos este correo para iniciar sesión."
        placeholder="tu@correo.com"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      {email.length > 0 && !emailValid && <Text style={styles.helper}>Revisa el correo: debe tener un formato válido.</Text>}

      <Text style={styles.sectionTitle}>Contraseña</Text>
      <View style={styles.passwordFieldWrapper}>
        <AppInput
          accessibilityLabel="Contraseña"
          accessibilityHint="Debe tener al menos 8 caracteres, letras y números."
          placeholder="Mínimo 8 caracteres"
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          style={styles.passwordInput}
        />
        <TouchableOpacity
          style={styles.togglePassword}
          onPress={() => setShowPassword((previous) => !previous)}
          accessibilityRole="button"
          accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          accessibilityState={{ expanded: showPassword }}
          hitSlop={8}
        >
          <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.muted} />
        </TouchableOpacity>
      </View>

      {password.length > 0 && !passwordValid && (
        <Text style={styles.helper}>La contraseña debe tener al menos 8 caracteres, incluir letras y números.</Text>
      )}
      {password.length > 0 && passwordValid && <Text style={styles.successText}>Contraseña segura y válida.</Text>}
    </View>
  );

  const renderStepContent = () => {
    if (currentStep.id === 'profile') {
      return renderProfileFields();
    }

    if (currentStep.id === 'assessment') {
      return (
        <View>
          <Text style={styles.sectionTitle}>Elige una respuesta en cada pregunta</Text>
          <Text style={styles.helperText}>No es un examen: solo nos ayuda a recomendar un punto de partida.</Text>
          {PLACEMENT_QUESTIONS.map((question, questionIndex) => (
            <View key={question.id} style={styles.assessmentQuestion}>
              <Text style={styles.questionPrompt}>{`${questionIndex + 1}. ${question.prompt}`}</Text>
              <View style={styles.optionsGrid}>
                {question.options.map((option) => {
                  const selected = assessmentAnswers[questionIndex] === option;
                  return (
                    <TouchableOpacity
                      key={option}
                      style={[styles.answerCard, selected && styles.optionCardActive]}
                      onPress={() => setAssessmentAnswers((current) => {
                        const answers = [...current];
                        answers[questionIndex] = option;
                        return answers;
                      })}
                      accessibilityRole="radio"
                      accessibilityLabel={option}
                      accessibilityState={{ selected }}
                    >
                      <Text style={[styles.optionTitle, selected && styles.optionTitleActive]}>{option}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ))}
          <TouchableOpacity
            style={styles.skipAssessment}
            onPress={() => {
              setPlacementAssessment(skipPlacementAssessment());
              setError('');
              Keyboard.dismiss();
              setStepIndex((previous) => previous + 1);
            }}
            accessibilityRole="button"
          >
            <Text style={styles.skipAssessmentText}>Empezar desde lo básico sin evaluación</Text>
          </TouchableOpacity>
          </View>
      );
    }

    if (currentStep.id === 'motivation') {
      return (
        <View>
          <Text style={styles.sectionTitle}>¿Para qué quieres aprender alemán?</Text>
          <View style={styles.optionsGrid}>
            {motivationOptions.map((option) => (
              <TouchableOpacity
                key={option.value}
                style={[styles.optionCard, motivation === option.value && styles.optionCardActive]}
                onPress={() => setMotivation(option.value)}
                accessibilityRole="radio"
                accessibilityLabel={`${option.value}. ${option.description}`}
                accessibilityState={{ selected: motivation === option.value }}
              >
                <Text style={[styles.optionTitle, motivation === option.value && styles.optionTitleActive]}>{option.value}</Text>
                <Text style={[styles.optionDescription, motivation === option.value && styles.optionDescriptionActive]}>{option.description}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      );
    }

    return (
      <View>
        <Text style={styles.sectionTitle}>¿Cuánto quieres practicar hoy?</Text>
        <Text style={styles.helperText}>Un ritmo realista hace que puedas mantenerlo en el tiempo.</Text>
        <View style={styles.optionsGrid}>
          {goalOptions.map((option) => (
            <TouchableOpacity
              key={option.value}
              style={[styles.optionCard, time === option.value && styles.optionCardActive]}
              onPress={() => setTime(option.value)}
              accessibilityRole="radio"
              accessibilityLabel={`${option.value}. ${option.description}`}
              accessibilityState={{ selected: time === option.value }}
            >
              <Text style={[styles.optionTitle, time === option.value && styles.optionTitleActive]}>{option.value}</Text>
              <Text style={[styles.optionDescription, time === option.value && styles.optionDescriptionActive]}>{option.description}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={styles.keyboardArea} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => (stepIndex === 0 ? navigation.goBack() : setStepIndex((previous) => previous - 1))}
          accessibilityRole="button"
          accessibilityLabel="Volver al paso anterior"
          hitSlop={8}
          style={styles.backControl}
        >
          <Ionicons accessible={false} name="arrow-back" size={24} color={colors.black} />
        </TouchableOpacity>
        <BrandLogo variant="tab" />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.progressHeader}>
          <Text style={styles.stepLabel} accessibilityLiveRegion="polite">Paso {stepIndex + 1} de {steps.length}</Text>
          <Text style={styles.remainingText}>{currentStep.title}</Text>
        </View>

        <View
          style={styles.progressTrack}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Progreso del registro"
          accessibilityValue={{ min: 0, max: 100, now: progress, text: `Paso ${stepIndex + 1} de ${steps.length}` }}
        >
          <View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardLabel} accessibilityRole="header">{currentStep.title}</Text>
          <Text style={styles.cardDescription}>{currentStep.description}</Text>
          <Text style={styles.summary}>{stepSummary}</Text>
        </View>

        {renderStepContent()}
      <View style={styles.footer}>
        {!!error && <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">{error}</Text>}
        <View style={styles.actions}>
          {stepIndex > 0 && (
            <AppButton
              title="Atrás"
              variant="secondary"
              onPress={() => setStepIndex((previous) => previous - 1)}
              style={styles.backButton}
            />
          )}
          <AppButton
            title={isLastStep ? 'Crear perfil' : 'Continuar'}
            onPress={handleNextStep}
            loading={loading}
            disabled={currentStep.id === 'profile' && !profileReady}
            style={[styles.primaryButton, stepIndex === 0 && styles.fullWidthButton]}
          />
        </View>
        <TouchableOpacity
          style={{ minHeight: 44, justifyContent: 'center', marginTop: spacing.sm }}
          onPress={() => navigation.navigate('Privacidad')}
          accessibilityRole="link"
          accessibilityLabel="Ver qué datos guarda Sprache y para qué"
        >
          <Text style={{ color: colors.muted, fontSize: typography.caption, textAlign: 'center', textDecorationLine: 'underline' }}>
            Qué datos guardamos y para qué
          </Text>
        </TouchableOpacity>
      </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  keyboardArea: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backControl: { minWidth: 44, minHeight: 44, alignItems: 'flex-start', justifyContent: 'center' },
  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 24 },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  stepLabel: { fontSize: typography.caption, fontWeight: typography.bold, letterSpacing: 1.2, color: colors.black, textTransform: 'uppercase' },
  remainingText: { fontSize: typography.small, color: colors.muted, fontWeight: typography.semibold },
  progressTrack: {
    height: 10,
    backgroundColor: colors.border,
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: 20,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: colors.gold,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: 18,
    marginBottom: 24,
    ...elevation.card,
  },
  cardLabel: { fontSize: typography.subtitle, fontWeight: typography.bold, color: colors.black, marginBottom: 6 },
  cardDescription: { fontSize: typography.small, color: colors.muted, marginBottom: spacing.md },
  summary: { fontSize: 15, color: colors.black, fontWeight: typography.semibold },
  sectionTitle: { fontSize: 18, fontWeight: typography.semibold, color: colors.black, marginBottom: spacing.md, marginTop: spacing.sm },
  helperText: { fontSize: 13, color: colors.muted, marginBottom: spacing.md },
  helper: { fontSize: typography.caption, color: colors.red, marginTop: -8, marginBottom: spacing.md },
  successText: { fontSize: typography.caption, color: colors.success, marginTop: -8, marginBottom: spacing.md },
  passwordFieldWrapper: { position: 'relative', marginBottom: 8 },
  passwordInput: { paddingRight: 46 },
  togglePassword: {
    position: 'absolute',
    right: 12,
    top: 14,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionsGrid: { gap: 10 },
  optionCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: 16,
    marginBottom: 10,
  },
  assessmentQuestion: { marginBottom: spacing.md },
  questionPrompt: { color: colors.black, fontSize: typography.body, fontWeight: typography.semibold, marginBottom: spacing.sm },
  answerCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radii.md, paddingHorizontal: 14, paddingVertical: 10, minHeight: 44, justifyContent: 'center', marginBottom: 6 },
  skipAssessment: { alignItems: 'center', paddingVertical: 12, marginBottom: spacing.md },
  skipAssessmentText: { color: colors.muted, fontSize: typography.small, textDecorationLine: 'underline', textAlign: 'center' },
  optionCardActive: {
    backgroundColor: colors.goldSoft,
    borderColor: colors.gold,
  },
  optionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.black,
    marginBottom: 4,
  },
  optionTitleActive: { color: colors.black },
  optionDescription: {
    fontSize: 13,
    color: colors.muted,
    lineHeight: 18,
  },
  optionDescriptionActive: { color: colors.black },
  footer: { paddingHorizontal: 20, paddingBottom: 20 },
  error: { color: colors.red, fontSize: typography.small, marginBottom: spacing.md },
  actions: { flexDirection: 'row', alignItems: 'center' },
  backButton: { flex: 0.9, marginRight: 12 },
  primaryButton: { flex: 1 },
  fullWidthButton: { flex: 1 },
});