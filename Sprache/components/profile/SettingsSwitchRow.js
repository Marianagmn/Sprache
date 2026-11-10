import React, { useState } from 'react';
import { ActivityIndicator, Switch, Text, View, StyleSheet } from 'react-native';
import { colors, spacing, typography } from '../../theme';

/**
 * Interruptor de ajuste. Muestra el valor guardado; mientras guarda refleja la intención del
 * usuario y, si falla, vuelve al valor real y lo explica junto al propio control.
 */
export default function SettingsSwitchRow({ title, description, value, onValueChange, disabled = false }) {
  const [pendingValue, setPendingValue] = useState(null);
  const [error, setError] = useState('');
  const isSaving = pendingValue !== null;
  const shownValue = isSaving ? pendingValue : Boolean(value);

  const handleChange = async (nextValue) => {
    if (isSaving) return;
    setError('');
    setPendingValue(nextValue);
    try {
      await onValueChange?.(nextValue);
    } catch (saveError) {
      console.error(`No se pudo guardar el ajuste "${title}".`, saveError);
      setError('No se guardó el cambio. Inténtalo de nuevo.');
    } finally {
      setPendingValue(null);
    }
  };

  return (
    <View style={styles.row}>
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        {!!description && <Text style={styles.description}>{description}</Text>}
        {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
      </View>
      {isSaving && <ActivityIndicator size="small" color={colors.muted} style={styles.spinner} />}
      <Switch
        value={shownValue}
        onValueChange={handleChange}
        disabled={disabled || isSaving}
        trackColor={{ false: colors.border, true: colors.gold }}
        thumbColor={colors.white}
        accessibilityLabel={title}
        accessibilityHint={description}
        accessibilityRole="switch"
        accessibilityState={{ checked: shownValue, disabled: disabled || isSaving, busy: isSaving }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  copy: { flex: 1, marginRight: spacing.md },
  title: { color: colors.black, fontSize: typography.body, fontWeight: typography.medium },
  description: { color: colors.muted, fontSize: typography.caption, marginTop: spacing.xs },
  error: { color: colors.redText, fontSize: typography.caption, marginTop: spacing.xs },
  spinner: { marginRight: spacing.sm },
});
