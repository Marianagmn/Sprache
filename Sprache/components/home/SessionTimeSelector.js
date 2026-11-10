import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MotionPressable from '../common/MotionPressable';
import { SESSION_TIME_OPTIONS } from '../../services/homeService';
import { colors, radii, spacing, typography } from '../../theme';

/**
 * Tiempo disponible para la sesión de ahora. Ajusta la práctica recomendada; no cambia la
 * meta diaria. Muestra el valor guardado y avisa si no se pudo guardar.
 */
export default function SessionTimeSelector({ value = null, onChange, title = '¿Cuánto tiempo tienes ahora?' }) {
  const [pendingValue, setPendingValue] = useState(undefined);
  const [error, setError] = useState('');
  const isSaving = pendingValue !== undefined;

  const select = async (minutes) => {
    if (isSaving || minutes === value) return;
    setError('');
    setPendingValue(minutes);
    try {
      await onChange?.(minutes);
    } catch (saveError) {
      console.error('No se pudo guardar el tiempo por sesión.', saveError);
      setError('No pudimos guardar tu elección. Inténtalo de nuevo.');
    } finally {
      setPendingValue(undefined);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel={title}>
        {SESSION_TIME_OPTIONS.map((option) => {
          const selected = (isSaving ? pendingValue : value) === option.value;
          return (
            <MotionPressable
              key={option.label}
              onPress={() => select(option.value)}
              disabled={isSaving}
              style={[styles.option, selected && styles.selectedOption]}
              accessibilityRole="radio"
              accessibilityLabel={option.value === null ? 'Sin límite de tiempo' : `${option.value} minutos`}
              aria-checked={selected}
              accessibilityState={{ selected, checked: selected, disabled: isSaving, busy: isSaving && selected }}
            >
              <Text style={[styles.optionText, selected && styles.selectedOptionText]}>{option.label}</Text>
            </MotionPressable>
          );
        })}
      </View>
      {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: spacing.lg },
  title: { color: colors.black, fontSize: typography.small, fontWeight: typography.semibold, marginBottom: spacing.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  selectedOption: { backgroundColor: colors.gold, borderColor: colors.gold },
  optionText: { color: colors.muted, fontSize: typography.small, fontWeight: typography.semibold },
  selectedOptionText: { color: colors.black },
  error: { color: colors.redText, fontSize: typography.small, marginTop: spacing.sm },
});
