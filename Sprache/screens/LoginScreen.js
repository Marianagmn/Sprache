import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, TouchableOpacity, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AppButton from '../components/common/AppButton';
import AppInput from '../components/common/AppInput';
import BrandLogo from '../components/common/BrandLogo';
import { useApp } from '../context/AppContext';
import { isRemoteApiConfigured } from '../services/apiService';
import { requestPasswordReset, resetPassword } from '../services/authService';
import { colors, elevation, radii, spacing, typography } from '../theme';

export default function LoginScreen({ navigation }) {
  const { loginUser } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Recuperación de cuenta (RF-023)
  const [recoveryModalVisible, setRecoveryModalVisible] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryToken, setRecoveryToken] = useState('');
  const [recoveryNewPassword, setRecoveryNewPassword] = useState('');
  const [recoveryStep, setRecoveryStep] = useState(1); // 1: pedir código, 2: ingresar código y contraseña
  const [recoveryError, setRecoveryError] = useState('');
  const [recoverySuccess, setRecoverySuccess] = useState('');
  const [recoveryLoading, setRecoveryLoading] = useState(false);

  const handleRequestToken = async () => {
    setRecoveryError('');
    setRecoveryLoading(true);
    try {
      const token = await requestPasswordReset(recoveryEmail);
      if (token) setRecoveryToken(token);
      setRecoveryStep(2);
      setRecoverySuccess('Código generado. Introduce tu código y la nueva contraseña.');
    } catch (err) {
      setRecoveryError(err.message || 'No se pudo generar el código.');
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleResetPassword = async () => {
    setRecoveryError('');
    setRecoveryLoading(true);
    try {
      await resetPassword({
        email: recoveryEmail,
        token: recoveryToken,
        newPassword: recoveryNewPassword,
      });
      setRecoverySuccess('¡Contraseña restablecida con éxito! Ya puedes iniciar sesión.');
      setTimeout(() => {
        setRecoveryModalVisible(false);
        setRecoveryStep(1);
        setRecoverySuccess('');
      }, 1500);
    } catch (err) {
      setRecoveryError(err.message || 'No se pudo restablecer la contraseña.');
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleLogin = async () => {
    setError('');
    setLoading(true);

    try {
      await loginUser({ email, password });
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={styles.keyboardArea} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
        <View style={styles.headerCard}>
          <BrandLogo variant="screen" style={styles.brandLogo} />
          <Text style={styles.title} accessibilityRole="header">Qué bueno verte</Text>
          <Text style={styles.subtitle}>Continúa tu rutina de alemán.</Text>
        </View>

        <View style={styles.noticeBox}>
          <Ionicons accessible={false} name="information-circle-outline" size={18} color={colors.black} style={styles.noticeIcon} />
          <Text style={styles.localNotice}>
            {isRemoteApiConfigured
              ? 'Tu progreso se guarda en tu cuenta de Sprache. Necesitas conexión para iniciar sesión.'
              : 'Esta demo guarda tu cuenta y progreso solo en este dispositivo.'}
          </Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Correo electrónico</Text>
          <AppInput
            accessibilityLabel="Correo electrónico"
            accessibilityHint="Introduce el correo asociado a tu cuenta."
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            returnKeyType="next"
          />

          <Text style={styles.label}>Contraseña</Text>
          <View style={styles.passwordFieldWrapper}>
            <AppInput
              accessibilityLabel="Contraseña"
              accessibilityHint="Introduce la contraseña de tu cuenta."
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              style={styles.passwordInput}
              returnKeyType="go"
              onSubmitEditing={handleLogin}
            />
            <TouchableOpacity
              style={styles.togglePassword}
              onPress={() => setShowPassword((previous) => !previous)}
              accessibilityRole="button"
              accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              accessibilityState={{ expanded: showPassword }}
              hitSlop={8}
            >
              <Ionicons accessible={false} name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.muted} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.forgotPasswordButton}
            onPress={() => {
              setRecoveryEmail(email);
              setRecoveryModalVisible(true);
              setRecoveryStep(1);
              setRecoveryError('');
              setRecoverySuccess('');
            }}
            accessibilityRole="button"
            accessibilityLabel="¿Olvidaste tu contraseña?"
          >
            <Text style={styles.forgotPasswordText}>¿Olvidaste tu contraseña?</Text>
          </TouchableOpacity>

          {!!error && <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">{error}</Text>}

          <AppButton
            title="Iniciar sesión"
            onPress={handleLogin}
            loading={loading}
            disabled={!email.trim() || !password}
            style={styles.button}
          />

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>o</Text>
            <View style={styles.dividerLine} />
          </View>

          <AppButton
            title="Crear una cuenta"
            variant="secondary"
            onPress={() => navigation.navigate('Register')}
            style={styles.secondaryButton}
          />
        </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={recoveryModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setRecoveryModalVisible(false)}
      >
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Recuperar contraseña</Text>
              <TouchableOpacity onPress={() => setRecoveryModalVisible(false)} hitSlop={10}>
                <Ionicons name="close" size={24} color={colors.black} />
              </TouchableOpacity>
            </View>

            {recoveryStep === 1 ? (
              <View>
                <Text style={styles.modalDescription}>
                  Introduce tu correo electrónico para generar un código de recuperación.
                </Text>
                <Text style={styles.label}>Correo electrónico</Text>
                <AppInput
                  accessibilityLabel="Correo electrónico para recuperar contraseña"
                  value={recoveryEmail}
                  onChangeText={setRecoveryEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
                {!!recoveryError && <Text style={styles.error}>{recoveryError}</Text>}
                <AppButton
                  title="Generar código"
                  onPress={handleRequestToken}
                  loading={recoveryLoading}
                  disabled={!recoveryEmail.trim()}
                  style={styles.button}
                />
              </View>
            ) : (
              <View>
                {!!recoverySuccess && <Text style={styles.recoverySuccessText}>{recoverySuccess}</Text>}
                <Text style={styles.label}>Código de recuperación</Text>
                <AppInput
                  accessibilityLabel="Código de recuperación"
                  value={recoveryToken}
                  onChangeText={setRecoveryToken}
                  autoCapitalize="characters"
                />
                <Text style={styles.label}>Nueva contraseña (mínimo 8 caracteres)</Text>
                <AppInput
                  accessibilityLabel="Nueva contraseña"
                  value={recoveryNewPassword}
                  onChangeText={setRecoveryNewPassword}
                  secureTextEntry
                />
                {!!recoveryError && <Text style={styles.error}>{recoveryError}</Text>}
                <AppButton
                  title="Restablecer contraseña"
                  onPress={handleResetPassword}
                  loading={recoveryLoading}
                  disabled={!recoveryToken.trim() || recoveryNewPassword.length < 8}
                  style={styles.button}
                />
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  keyboardArea: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  headerCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: 24,
    alignItems: 'center',
    marginBottom: 20,
    ...elevation.card,
  },
  brandLogo: { marginBottom: spacing.md },
  title: { color: colors.black, fontSize: typography.title, fontWeight: typography.heavy, marginBottom: 6 },
  subtitle: { color: colors.muted, fontSize: typography.body, fontWeight: typography.medium, textAlign: 'center' },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.goldSoft,
    borderRadius: radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 20,
  },
  noticeIcon: { marginRight: 8 },
  localNotice: { flex: 1, color: colors.text, fontSize: 13, lineHeight: 18 },
  form: { width: '100%' },
  label: { color: colors.text, fontSize: typography.small, fontWeight: typography.bold, marginBottom: spacing.sm },
  passwordFieldWrapper: { position: 'relative' },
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
  error: { color: colors.red, fontSize: typography.small, marginTop: spacing.sm, marginBottom: spacing.md },
  button: { marginTop: 8, marginBottom: 8 },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 12,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
    marginHorizontal: 12,
  },
  secondaryButton: { marginTop: 4 },
  forgotPasswordButton: {
    alignSelf: 'flex-end',
    marginTop: 6,
    marginBottom: 10,
    paddingVertical: 4,
  },
  forgotPasswordText: {
    color: colors.muted,
    fontSize: typography.small,
    fontWeight: typography.medium,
    textDecorationLine: 'underline',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: 24,
    ...elevation.card,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: typography.title,
    fontWeight: typography.bold,
    color: colors.black,
  },
  modalDescription: {
    fontSize: typography.body,
    color: colors.muted,
    marginBottom: 16,
  },
  recoverySuccessText: {
    fontSize: typography.small,
    color: colors.green,
    fontWeight: typography.bold,
    marginBottom: 12,
  },
});
