import React, { useState } from 'react';
import { Share, KeyboardAvoidingView, Modal, Platform, Text, TextInput, StyleSheet, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { useReduceMotion } from '../context/MotionPreferencesContext';
import AppButton from '../components/common/AppButton';
import ConfirmDialog from '../components/common/ConfirmDialog';
import { initialUser } from '../data/user';
import ProfileHeader from '../components/profile/ProfileHeader';
import BrandLogo from '../components/common/BrandLogo';
import GoalCard from '../components/profile/GoalCard';
import ProfileStats from '../components/profile/ProfileStats';
import SettingsSection from '../components/profile/SettingsSection';
import SettingsRow from '../components/profile/SettingsRow';
import SettingsSwitchRow from '../components/profile/SettingsSwitchRow';
import MascotCustomization from '../components/profile/MascotCustomization';
import SessionTimeSelector from '../components/home/SessionTimeSelector';
import { getSessionMinutes } from '../services/homeService';
import { getMascotMood } from '../services/mascotRewardsService';
import { isRemoteApiConfigured } from '../services/apiService';
import { colors, radii, spacing, typography } from '../theme';

const DEFAULT_PREFERENCES = initialUser.preferences;

export default function ProfileScreen({ navigation }) {
  const {
    user,
    editProfile,
    logoutUser,
    resetUserProgress,
    deleteUserAccount,
    exportAccountData,
    saveMascotAccessory,
    dismissMascotRewardNotice,
  } = useApp();
  const reduceMotion = useReduceMotion();
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(user.name);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [accountActionError, setAccountActionError] = useState('');
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const studiedTime = user.studiedSeconds >= 60
    ? `${Math.floor(user.studiedSeconds / 60)} min ${user.studiedSeconds % 60} s`
    : `${user.studiedSeconds || 0} s`;

  const handleLogout = async () => {
    setAccountActionError('');
    setIsLoggingOut(true);
    try {
      await logoutUser();
    } catch (error) {
      console.error('No se pudo cerrar la sesión.', error);
      setAccountActionError('No pudimos cerrar la sesión. Inténtalo de nuevo.');
    } finally {
      setIsLoggingOut(false);
    }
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

  const [isExporting, setIsExporting] = useState(false);
  const handleExport = async () => {
    setAccountActionError('');
    setIsExporting(true);
    try {
      const json = JSON.stringify(await exportAccountData(), null, 2);
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'sprache-datos.json';
        link.click();
        URL.revokeObjectURL(url);
      } else {
        await Share.share({ title: 'Mis datos de Sprache', message: json });
      }
    } catch (error) {
      console.error('No se pudieron exportar los datos.', error);
      setAccountActionError('No pudimos preparar la copia de tus datos. Inténtalo de nuevo.');
    } finally {
      setIsExporting(false);
    }
  };

  // Acciones que piden confirmación; el diálogo muestra su propio progreso y error.
  const confirmations = {
    resetProgress: {
      title: 'Reiniciar progreso',
      message: 'Se borrarán tus sesiones, XP, palabras y avance en lecturas y teoría. Se conservan tu perfil, tus ajustes, los días aprendidos y los accesorios del osito. No se puede deshacer.',
      confirmLabel: 'Reiniciar progreso',
      onConfirm: () => resetUserProgress(),
    },
    resetPreferences: {
      title: 'Restablecer ajustes',
      message: 'Los ajustes de experiencia (tiempo por sesión, orden de los repasos, animaciones y respuesta háptica) vuelven a sus valores iniciales. Tu progreso, tu meta diaria y tu cuenta no cambian.',
      confirmLabel: 'Restablecer ajustes',
      onConfirm: () => editProfile({ preferences: DEFAULT_PREFERENCES }),
    },
    deleteAccount: {
      title: 'Eliminar cuenta',
      message: `Se eliminarán definitivamente la cuenta ${user.email || ''} y todo su progreso${isRemoteApiConfigured ? ', en el servidor y en este dispositivo' : ' de este dispositivo'}. No se puede deshacer. Escribe tu contraseña para confirmar.`,
      confirmLabel: 'Eliminar mi cuenta',
      requirePassword: true,
      onConfirm: (password) => deleteUserAccount(password),
    },
  };
  const activeConfirmation = confirmations[confirmation];

  // Cada control muestra su propio estado de guardado y error; aquí solo se delega el cambio.
  const handleGoalChange = (dailyGoal) => editProfile({ dailyGoal });
  const savePreference = (preference) => editProfile({ preferences: preference });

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

        {accountActionError ? <Text style={styles.accountActionError} accessibilityRole="alert">{accountActionError}</Text> : null}

        <MascotCustomization
          totalLearningDays={user.totalLearningDays || 0}
          longestStreak={user.longestStreak || 0}
          currentStreak={user.streak || 0}
          mascot={user.mascot}
          mood={getMascotMood(user).mood}
          reduceMotion={reduceMotion}
          onSelectAccessory={saveMascotAccessory}
          onDismissReward={dismissMascotRewardNotice}
        />

        <SettingsSection title="Experiencia">
          <View style={styles.sessionTime}>
            <SessionTimeSelector
              title="Tiempo por sesión"
              value={getSessionMinutes(user)}
              onChange={(sessionMinutes) => savePreference({ sessionMinutes })}
            />
            <Text style={styles.settingHint}>Inicio te recomienda prácticas que quepan en este tiempo.</Text>
          </View>
          <SettingsSwitchRow
            title="Mezclar temas en los repasos"
            description={user.preferences?.reviewOrder === 'priority'
              ? 'Ahora los repasos van por urgencia: primero lo más atrasado.'
              : 'Los repasos alternan vocabulario, gramática y demás, en vez de agrupar por tema.'}
            value={user.preferences?.reviewOrder !== 'priority'}
            onValueChange={(mixed) => savePreference({ reviewOrder: mixed ? 'interleaved' : 'priority' })}
          />
          <SettingsSwitchRow
            title="Reducir animaciones"
            description={reduceMotion && !user.preferences?.reduceMotion
              ? 'Tu dispositivo ya pide reducir el movimiento; la app lo respeta.'
              : 'Quita transiciones y efectos de movimiento en la app.'}
            value={Boolean(user.preferences?.reduceMotion)}
            onValueChange={(enabled) => savePreference({ reduceMotion: enabled })}
          />
          {Platform.OS !== 'web' && (
            <SettingsSwitchRow
              title="Respuesta háptica"
              description="Vibración breve al comprobar cada respuesta."
              value={Boolean(user.preferences?.hapticsEnabled)}
              onValueChange={(hapticsEnabled) => savePreference({ hapticsEnabled })}
            />
          )}
        </SettingsSection>

        <SettingsSection title="Ajustes de la cuenta">
          <SettingsRow iconName="person-outline" title="Editar nombre" onPress={() => { setName(user.name); setIsEditing(true); }} />
          <SettingsRow
            iconName="refresh-outline"
            title="Reiniciar progreso"
            onPress={() => setConfirmation('resetProgress')}
          />
          <SettingsRow iconName="options-outline" title="Restablecer ajustes" onPress={() => setConfirmation('resetPreferences')} />
          <SettingsRow
            iconName="log-out-outline"
            title={isLoggingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
            danger
            onPress={isLoggingOut ? undefined : handleLogout}
          />
          <SettingsRow iconName="shield-checkmark-outline" title="Privacidad y datos" onPress={() => navigation.navigate('Privacidad')} />
          <SettingsRow
            iconName="download-outline"
            title={isExporting ? 'Preparando tu copia...' : 'Descargar mis datos'}
            onPress={isExporting ? undefined : handleExport}
          />
          <SettingsRow iconName="trash-outline" title="Eliminar cuenta" danger onPress={() => setConfirmation('deleteAccount')} />
        </SettingsSection>
        <Text style={styles.dataNote}>
          {isRemoteApiConfigured
            ? 'Tu cuenta y tu progreso se guardan en el servidor de Sprache. Cerrar sesión solo los quita de este dispositivo; eliminar la cuenta los borra de forma definitiva.'
            : 'Modo demo: tu cuenta y tu progreso se guardan solo en este dispositivo.'}
        </Text>
      </ScrollView>

      <ConfirmDialog
        visible={Boolean(activeConfirmation)}
        onClose={() => setConfirmation(null)}
        {...activeConfirmation}
      />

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
  sessionTime: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  settingHint: { color: colors.muted, fontSize: typography.caption, marginTop: -spacing.sm, marginBottom: spacing.sm },
  successText: { color: colors.success, fontSize: typography.small, marginBottom: spacing.md, textAlign: 'center' },
  dataNote: { color: colors.muted, fontSize: typography.caption, lineHeight: 18, textAlign: 'center', marginTop: spacing.md, marginBottom: spacing.xl },
  accountActionError: { color: colors.red, fontSize: typography.small, lineHeight: 20, marginVertical: spacing.md, textAlign: 'center' },
});