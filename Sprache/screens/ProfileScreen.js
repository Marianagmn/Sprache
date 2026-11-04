import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Text, TextInput, StyleSheet, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { useReduceMotion } from '../context/MotionPreferencesContext';
import AppButton from '../components/common/AppButton';
import ProfileHeader from '../components/profile/ProfileHeader';
import BrandLogo from '../components/common/BrandLogo';
import GoalCard from '../components/profile/GoalCard';
import ProfileStats from '../components/profile/ProfileStats';
import SettingsSection from '../components/profile/SettingsSection';
import SettingsRow from '../components/profile/SettingsRow';
import SettingsSwitchRow from '../components/profile/SettingsSwitchRow';
import MascotCustomization from '../components/profile/MascotCustomization';
import { colors, radii, spacing, typography } from '../theme';

export default function ProfileScreen({ navigation }) {
  const {
    user,
    editProfile,
    logoutUser,
    resetUserProgress,
    saveMascotAccessory,
    dismissMascotRewardNotice,
  } = useApp();
  const reduceMotion = useReduceMotion();
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(user.name);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const studiedTime = user.studiedSeconds >= 60
    ? `${Math.floor(user.studiedSeconds / 60)} min ${user.studiedSeconds % 60} s`
    : `${user.studiedSeconds || 0} s`;

  const handleLogout = async () => {
    await logoutUser();
  };

  const handleSaveProfile = async () => {
    if (!name.trim()) {
      return;
    }
    setIsSaving(true);
    setSaveError('');
    setSaveSuccess(false);
    try {
      await editProfile({ name });
      setIsEditing(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (error) {
      setSaveError(error.message || 'No se pudo guardar el perfil. Inténtalo de nuevo.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetProgress = () => {
    Alert.alert('Reiniciar progreso', 'Se borrarán tus sesiones y estadísticas de práctica. Tu perfil, días aprendidos y accesorios de la mascota se conservarán.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Reiniciar', style: 'destructive', onPress: resetUserProgress },
    ]);
  };

  const handleGoalChange = async (dailyGoal) => {
    await editProfile({ dailyGoal });
  };

  const handleHapticsChange = async (hapticsEnabled) => {
    await editProfile({ preferences: { hapticsEnabled } });
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.brandHeader}>
          <Text style={styles.brandTitle} accessibilityRole="header">Tu Perfil</Text>
          <BrandLogo variant="tab" />
        </View>

        <ProfileHeader name={user.name} level={user.level} motivation={user.motivation} />

        <GoalCard dailyGoal={user.dailyGoal} completedSeconds={user.todaySeconds || 0} onGoalChange={handleGoalChange} />

        <ProfileStats
          stats={[
            { iconName: 'flame', color: colors.red, value: `${user.streak} días`, label: 'Racha' },
            { iconName: 'calendar', color: colors.gold, value: `${user.totalLearningDays || 0}`, label: 'Días aprendidos' },
            { iconName: 'time', color: colors.black, value: studiedTime, label: 'Tiempo practicado' },
            { iconName: 'school', color: colors.gold, value: `${user.learnedWords}`, label: 'Palabras' },
          ]}
        />

        <MascotCustomization
          totalLearningDays={user.totalLearningDays || 0}
          longestStreak={user.longestStreak || 0}
          currentStreak={user.streak || 0}
          mascot={user.mascot}
          reduceMotion={reduceMotion}
          onSelectAccessory={saveMascotAccessory}
          onDismissReward={dismissMascotRewardNotice}
        />

        {Platform.OS !== 'web' && (
          <SettingsSection title="Experiencia">
            <SettingsSwitchRow
              title="Respuesta háptica"
              description={`Vibración breve al comprobar respuestas. ${user.preferences?.hapticsEnabled === undefined ? '(Por defecto)' : ''}`}
              value={Boolean(user.preferences?.hapticsEnabled)}
              onValueChange={handleHapticsChange}
            />
          </SettingsSection>
        )}

        <SettingsSection title="Ajustes de la cuenta">
          <SettingsRow iconName="person-outline" title="Editar nombre" onPress={() => { setName(user.name); setIsEditing(true); }} />
          <SettingsRow iconName="refresh-outline" title="Reiniciar progreso local" onPress={handleResetProgress} />
          <SettingsRow iconName="log-out-outline" title="Cerrar sesión" danger onPress={handleLogout} />
        </SettingsSection>
      </ScrollView>

      <Modal
        visible={isEditing}
        transparent
        animationType={reduceMotion ? 'none' : 'fade'}
        onRequestClose={() => setIsEditing(false)}
      >
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle} accessibilityRole="header">Editar perfil</Text>
            <TextInput
              style={styles.nameInput}
              value={name}
              onChangeText={setName}
              placeholder="Tu nombre"
              autoCapitalize="words"
              accessibilityLabel="Nombre del perfil"
              accessibilityHint="Escribe el nuevo nombre que se mostrará en tu perfil."
              returnKeyType="done"
            />
            {saveError ? <Text style={styles.errorText}>{saveError}</Text> : null}
            {saveSuccess ? <Text style={styles.successText}>✓ Guardado correctamente</Text> : null}
            <AppButton title={isSaving ? 'Guardando...' : 'Guardar'} onPress={handleSaveProfile} disabled={!name.trim() || isSaving} style={styles.modalButton} />
            <AppButton title="Cancelar" variant="secondary" onPress={() => setIsEditing(false)} disabled={isSaving} />
          </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: 20 },
  brandHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  brandTitle: { color: colors.black, fontSize: typography.title, fontWeight: typography.bold },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  modalScroll: { flexGrow: 1, justifyContent: 'center' },
  modalCard: { backgroundColor: colors.surface, borderRadius: radii.xl, padding: 22 },
  modalTitle: { color: colors.black, fontSize: typography.subtitle, fontWeight: typography.bold, marginBottom: spacing.lg },
  nameInput: { borderWidth: 1, borderColor: colors.border, borderRadius: radii.md, padding: 14, fontSize: typography.body, color: colors.black, marginBottom: spacing.lg },
  modalButton: { marginBottom: spacing.sm },
  errorText: { color: colors.red, fontSize: typography.small, marginBottom: spacing.md, textAlign: 'center' },
  successText: { color: colors.green, fontSize: typography.small, marginBottom: spacing.md, textAlign: 'center' },
});