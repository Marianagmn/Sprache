import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import AppButton from './AppButton';
import { useReduceMotion } from '../../context/MotionPreferencesContext';
import { colors, radii, spacing, typography } from '../../theme';

/**
 * Confirmación de acciones importantes. Funciona igual en Android, iOS y web (Alert no existe
 * en web), muestra el progreso y el error de la acción, y puede pedir la contraseña.
 */
export default function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirmar',
  requirePassword = false,
  onConfirm,
  onClose,
}) {
  const reduceMotion = useReduceMotion();
  const [password, setPassword] = useState('');
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (visible) {
      setPassword('');
      setError('');
      setIsWorking(false);
    }
  }, [visible]);

  const confirm = async () => {
    if (isWorking) return;
    setError('');
    setIsWorking(true);
    try {
      await onConfirm?.(password);
      onClose?.();
    } catch (actionError) {
      console.error(`No se pudo completar "${title}".`, actionError);
      setError(actionError?.message || 'No pudimos completar la acción. Inténtalo de nuevo.');
      setIsWorking(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={isWorking ? undefined : onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.card} accessibilityViewIsModal accessibilityRole="alert">
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          <Text style={styles.message}>{message}</Text>
          {requirePassword && (
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="Tu contraseña"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isWorking}
              accessibilityLabel="Contraseña para confirmar"
              returnKeyType="done"
              onSubmitEditing={confirm}
            />
          )}
          {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
          <AppButton
            title={confirmLabel}
            onPress={confirm}
            loading={isWorking}
            disabled={requirePassword && !password}
            style={styles.confirm}
            textStyle={styles.confirmText}
          />
          <AppButton title="Cancelar" variant="secondary" onPress={onClose} disabled={isWorking} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  card: { backgroundColor: colors.surface, borderRadius: radii.xl, padding: 22 },
  title: { color: colors.black, fontSize: typography.subtitle, fontWeight: typography.bold, marginBottom: spacing.sm },
  message: { color: colors.muted, fontSize: typography.small, lineHeight: 21, marginBottom: spacing.lg },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radii.md, padding: 14, fontSize: typography.body, color: colors.black, marginBottom: spacing.md },
  error: { color: colors.redText, fontSize: typography.small, marginBottom: spacing.md },
  confirm: { backgroundColor: colors.red, marginBottom: spacing.sm },
  confirmText: { color: colors.white },
});
