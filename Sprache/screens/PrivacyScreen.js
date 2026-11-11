import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ScreenHeader from '../components/common/ScreenHeader';
import AppButton from '../components/common/AppButton';
import { DATA_INVENTORY, PRIVACY_COMMITMENTS, PRIVACY_UPDATED_AT, USER_RIGHTS } from '../data/privacy';
import { isRemoteApiConfigured } from '../services/apiService';
import { colors, radii, spacing, typography } from '../theme';

/** Qué datos guarda Sprache, para qué, dónde, hasta cuándo y cómo controlarlos. */
export default function PrivacyScreen({ navigation }) {
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Privacidad y datos" subtitle={`Qué guardamos y para qué. Actualizado el ${PRIVACY_UPDATED_AT}.`} />
        {!isRemoteApiConfigured && (
          <Text style={styles.demoNote}>Estás en la demo sin servidor: todo lo que aquí dice “servidor” se guarda solo en este dispositivo.</Text>
        )}

        {DATA_INVENTORY.map((item) => (
          <View key={item.id} style={styles.card}>
            <Text style={styles.cardTitle} accessibilityRole="header">{item.title}</Text>
            <Text style={styles.text}>{item.what}</Text>
            <Text style={styles.label}>Para qué</Text>
            <Text style={styles.text}>{item.purpose}</Text>
            <Text style={styles.label}>Dónde</Text>
            <Text style={styles.text}>{item.stored}</Text>
            <Text style={styles.label}>Hasta cuándo</Text>
            <Text style={styles.text}>{item.retention}</Text>
          </View>
        ))}

        <Text style={styles.sectionTitle} accessibilityRole="header">Lo que no hacemos</Text>
        <View style={styles.card}>
          {PRIVACY_COMMITMENTS.map((commitment) => (
            <Text key={commitment} style={styles.listItem}>• {commitment}</Text>
          ))}
        </View>

        <Text style={styles.sectionTitle} accessibilityRole="header">Tú decides</Text>
        <View style={styles.card}>
          {USER_RIGHTS.map((right) => (
            <View key={right.action} style={styles.right}>
              <Text style={styles.rightAction}>{right.action}</Text>
              <Text style={styles.text}>{right.where}</Text>
            </View>
          ))}
        </View>

        <AppButton title="Volver" variant="secondary" onPress={() => navigation.goBack()} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: 20, paddingBottom: spacing.xxl },
  demoNote: { backgroundColor: colors.goldSoft, color: colors.black, borderRadius: radii.md, padding: spacing.md, fontSize: typography.small, lineHeight: 20, marginBottom: spacing.lg },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, marginBottom: spacing.lg },
  cardTitle: { color: colors.black, fontSize: typography.body, fontWeight: typography.bold, marginBottom: spacing.xs },
  sectionTitle: { color: colors.black, fontSize: typography.subtitle, fontWeight: typography.semibold, marginBottom: spacing.md },
  label: { color: colors.muted, fontSize: typography.caption, fontWeight: typography.bold, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: spacing.md },
  text: { color: colors.text, fontSize: typography.small, lineHeight: 21, marginTop: 2 },
  listItem: { color: colors.text, fontSize: typography.small, lineHeight: 21, marginBottom: spacing.sm },
  right: { marginBottom: spacing.md },
  rightAction: { color: colors.black, fontSize: typography.small, fontWeight: typography.bold },
});
