import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MascotAvatar from '../profile/MascotAvatar';
import { colors, radii, spacing, typography } from '../../theme';

/** El osito saluda en Inicio con un mensaje según la práctica de hoy. */
export default function MascotGreeting({ mascot, mood, title, message }) {
  return (
    <View style={styles.row}>
      <MascotAvatar mascot={mascot} mood={mood} size="medium" />
      <View style={styles.bubble} accessible accessibilityRole="text" accessibilityLabel={`${title}. ${message}`}>
        <View style={styles.tail} />
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  bubble: { flex: 1, backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, marginLeft: spacing.md },
  tail: { position: 'absolute', left: -7, top: '50%', width: 12, height: 12, backgroundColor: colors.surface, borderLeftWidth: 1, borderBottomWidth: 1, borderColor: colors.border, transform: [{ rotate: '45deg' }] },
  title: { color: colors.black, fontSize: typography.body, fontWeight: typography.bold },
  message: { color: colors.muted, fontSize: typography.small, lineHeight: 20, marginTop: 2 },
});
