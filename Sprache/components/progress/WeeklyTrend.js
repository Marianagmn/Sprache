import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, typography } from '../../theme';

/** Comparación de las últimas semanas: una barra por semana y una frase descriptiva. */
export default function WeeklyTrend({ trend }) {
  const maxMinutes = Math.max(1, ...trend.weeks.map((week) => week.minutes));
  return (
    <View style={styles.card}>
      <Text style={styles.summary}>{trend.summary}</Text>
      {trend.hasHistory && trend.weeks.map((week) => (
        <View
          key={week.weekStart}
          style={styles.row}
          accessible
          accessibilityLabel={`${week.label}: ${week.minutes} minutos en ${week.sessions} ${week.sessions === 1 ? 'práctica' : 'prácticas'}`}
        >
          <Text style={[styles.label, week.isCurrent && styles.currentLabel]}>{week.label}</Text>
          <View style={styles.track}>
            <View style={[styles.bar, week.isCurrent && styles.currentBar, { width: `${Math.max(2, (week.minutes / maxMinutes) * 100)}%` }]} />
          </View>
          <Text style={styles.value}>{week.minutes} min</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, marginBottom: spacing.xl },
  summary: { color: colors.text, fontSize: typography.small, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  label: { width: 112, color: colors.muted, fontSize: typography.caption },
  currentLabel: { color: colors.black, fontWeight: typography.bold },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.background, marginHorizontal: spacing.sm },
  bar: { height: 10, borderRadius: 5, backgroundColor: colors.border },
  currentBar: { backgroundColor: colors.gold },
  value: { width: 56, textAlign: 'right', color: colors.black, fontSize: typography.caption, fontWeight: typography.semibold },
});
