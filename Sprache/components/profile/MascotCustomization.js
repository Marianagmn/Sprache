import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getNextMascotReward, MASCOT_ACCESSORIES, MASCOT_SLOTS } from '../../services/mascotRewardsService';
import MascotAvatar from './MascotAvatar';
import AppButton from '../common/AppButton';
import MotionPressable from '../common/MotionPressable';
import ProgressBar from '../common/ProgressBar';
import { colors, radii, spacing, typography } from '../../theme';

const daysLabel = (days) => `${days} ${days === 1 ? 'día' : 'días'}`;

export default function MascotCustomization({
  totalLearningDays = 0,
  longestStreak = 0,
  currentStreak = 0,
  mascot = {},
  mood = 'happy',
  reduceMotion = false,
  onSelectAccessory,
  onDismissReward,
}) {
  const [saveError, setSaveError] = useState('');
  const [pendingKey, setPendingKey] = useState(null);
  const scale = useRef(new Animated.Value(1)).current;
  const unlockedIds = new Set(mascot.unlockedAccessoryIds || []);
  const selected = mascot.selectedAccessories || {};
  const newRewards = MASCOT_ACCESSORIES.filter((item) => (
    (mascot.newlyUnlockedAccessoryIds || []).includes(item.id)
  ));
  const nextReward = getNextMascotReward(mascot, longestStreak);
  const firstSlotWithUnlocked = MASCOT_SLOTS.find((slot) => (
    MASCOT_ACCESSORIES.some((item) => item.slot === slot.id && unlockedIds.has(item.id))
  ));
  const [activeSlot, setActiveSlot] = useState(firstSlotWithUnlocked?.id || MASCOT_SLOTS[0].id);
  const slotAccessories = MASCOT_ACCESSORIES.filter((item) => item.slot === activeSlot);
  const selectedId = selected[activeSlot] || null;

  useEffect(() => {
    if (!newRewards.length || reduceMotion) return;
    Animated.sequence([
      Animated.spring(scale, { toValue: 1.08, speed: 20, useNativeDriver: false }),
      Animated.spring(scale, { toValue: 1, speed: 20, useNativeDriver: false }),
    ]).start();
  }, [newRewards.length, reduceMotion, scale]);

  const updateAccessory = async (slot, accessoryId) => {
    if (pendingKey) return;
    setSaveError('');
    setPendingKey(`${slot}:${accessoryId}`);
    try {
      await onSelectAccessory(slot, accessoryId);
    } catch (error) {
      console.error('No se pudo guardar la personalización de la mascota.', error);
      setSaveError('No se pudo guardar el accesorio. Inténtalo de nuevo.');
    } finally {
      setPendingKey(null);
    }
  };

  const dismissReward = async () => {
    setSaveError('');
    try {
      await onDismissReward();
    } catch (error) {
      console.error('No se pudo guardar la notificación de recompensa.', error);
      setSaveError('No se pudo guardar este aviso. Puedes volver a intentarlo.');
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        <Text style={styles.title} accessibilityRole="header">Tu osito</Text>
        <Text style={styles.collection}>
          {unlockedIds.size}/{MASCOT_ACCESSORIES.length} accesorios
        </Text>
      </View>

      <View style={styles.mascotStage}>
        <Animated.View style={{ transform: [{ scale }] }}>
          <MascotAvatar mascot={mascot} mood={mood} />
        </Animated.View>
      </View>

      <View style={styles.stats}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{currentStreak}</Text>
          <Text style={styles.statLabel}>Racha actual</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{longestStreak}</Text>
          <Text style={styles.statLabel}>Mejor racha</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{totalLearningDays}</Text>
          <Text style={styles.statLabel}>Días aprendidos</Text>
        </View>
      </View>

      {newRewards.length > 0 && (
        <View style={styles.rewardNotice} accessibilityLiveRegion="polite">
          <Text style={styles.rewardTitle}>¡Accesorio nuevo!</Text>
          <Text style={styles.rewardText}>
            {newRewards.map((item) => `${item.emoji} ${item.label}`).join(' · ')} ya está en tu colección.
          </Text>
          <AppButton title="¡Qué bien!" onPress={dismissReward} style={styles.noticeButton} />
        </View>
      )}

      {nextReward ? (
        <View style={styles.nextReward}>
          <Text style={styles.nextRewardTitle}>
            Próximo: {nextReward.accessory.emoji} {nextReward.accessory.label}
          </Text>
          <ProgressBar
            progress={nextReward.progress * 100}
            accessibilityLabel={`Progreso hacia ${nextReward.accessory.label}`}
            accessibilityValue={{ min: 0, max: nextReward.accessory.streakDays, now: Math.min(longestStreak, nextReward.accessory.streakDays) }}
            style={styles.nextRewardBar}
          />
          <Text style={styles.nextRewardText}>
            Se desbloquea con una racha de {daysLabel(nextReward.accessory.streakDays)}. Tu mejor racha es de {daysLabel(longestStreak)}.
          </Text>
        </View>
      ) : (
        <Text style={styles.nextRewardText}>¡Tienes la colección completa!</Text>
      )}

      <Text style={styles.sectionTitle}>Personalizar</Text>
      <View style={styles.slotTabs} accessibilityRole="tablist">
        {MASCOT_SLOTS.map((slot) => {
          const active = slot.id === activeSlot;
          const total = MASCOT_ACCESSORIES.filter((item) => item.slot === slot.id);
          const owned = total.filter((item) => unlockedIds.has(item.id)).length;
          return (
            <MotionPressable
              key={slot.id}
              onPress={() => setActiveSlot(slot.id)}
              style={[styles.slotTab, active && styles.activeSlotTab]}
              accessibilityRole="tab"
              accessibilityLabel={`${slot.label}, ${owned} de ${total.length} en tu colección`}
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.slotTabText, active && styles.activeSlotTabText]}>{slot.label}</Text>
            </MotionPressable>
          );
        })}
      </View>

      <View style={styles.options}>
        <MotionPressable
          onPress={() => updateAccessory(activeSlot, null)}
          disabled={Boolean(pendingKey)}
          style={[styles.option, selectedId === null && styles.selectedOption]}
          accessibilityRole="radio"
          accessibilityLabel="Sin accesorio"
          aria-checked={selectedId === null}
          accessibilityState={{ selected: selectedId === null, checked: selectedId === null, disabled: Boolean(pendingKey) }}
        >
          <Ionicons accessible={false} name="close-circle-outline" size={26} color={colors.muted} />
          <Text style={styles.optionText}>Ninguno</Text>
        </MotionPressable>
        {slotAccessories.map((item) => {
          const unlocked = unlockedIds.has(item.id);
          const isSelected = selectedId === item.id;
          const isPending = pendingKey === `${activeSlot}:${item.id}`;
          return (
            <MotionPressable
              key={item.id}
              onPress={() => updateAccessory(activeSlot, item.id)}
              disabled={!unlocked || Boolean(pendingKey)}
              style={[styles.option, isSelected && styles.selectedOption, !unlocked && styles.lockedOption]}
              accessibilityRole="radio"
              accessibilityLabel={unlocked
                ? `${item.label}${isSelected ? ', puesto' : ''}`
                : `${item.label}, bloqueado. Se desbloquea con una racha de ${daysLabel(item.streakDays)}`}
              aria-checked={isSelected}
              accessibilityState={{ selected: isSelected, checked: isSelected, disabled: !unlocked, busy: isPending }}
            >
              {unlocked
                ? <Text style={styles.optionEmoji}>{item.emoji}</Text>
                : <Ionicons accessible={false} name="lock-closed" size={24} color={colors.muted} />}
              <Text style={styles.optionText}>{item.label}</Text>
              <Text style={styles.milestone}>
                {isPending ? 'Guardando…' : unlocked ? (isSelected ? 'Puesto' : 'Tocar para poner') : `Racha de ${daysLabel(item.streakDays)}`}
              </Text>
            </MotionPressable>
          );
        })}
      </View>

      <Text style={styles.restNote}>Los accesorios que consigues son tuyos para siempre, aunque descanses unos días.</Text>
      {!!saveError && <Text style={styles.error} accessibilityRole="alert">{saveError}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.xl },
  heading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  title: { color: colors.black, fontSize: typography.subtitle, fontWeight: typography.bold },
  collection: { color: colors.muted, fontSize: typography.small, fontWeight: typography.semibold },
  mascotStage: { alignItems: 'center', paddingVertical: spacing.md },
  stats: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: spacing.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: spacing.xs },
  statValue: { color: colors.black, fontSize: typography.subtitle, fontWeight: typography.bold },
  statLabel: { color: colors.muted, fontSize: typography.caption, textAlign: 'center', marginTop: spacing.xs },
  rewardNotice: { backgroundColor: colors.successSoft, borderRadius: radii.md, padding: spacing.md, marginTop: spacing.md },
  rewardTitle: { color: colors.success, fontSize: typography.body, fontWeight: typography.bold },
  rewardText: { color: colors.text, fontSize: typography.small, lineHeight: 21, marginTop: spacing.xs },
  noticeButton: { marginTop: spacing.md },
  nextReward: { backgroundColor: colors.background, borderRadius: radii.md, padding: spacing.md, marginTop: spacing.md },
  nextRewardTitle: { color: colors.black, fontSize: typography.small, fontWeight: typography.bold, marginBottom: spacing.sm },
  nextRewardBar: { height: 8, borderRadius: 4, marginBottom: spacing.sm },
  nextRewardText: { color: colors.muted, fontSize: typography.caption, lineHeight: 18 },
  sectionTitle: { color: colors.black, fontSize: typography.body, fontWeight: typography.bold, marginTop: spacing.lg, marginBottom: spacing.sm },
  slotTabs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  slotTab: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border },
  activeSlotTab: { backgroundColor: colors.black, borderColor: colors.black },
  slotTabText: { color: colors.muted, fontSize: typography.small, fontWeight: typography.semibold },
  activeSlotTabText: { color: colors.white },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: { width: 104, minHeight: 96, alignItems: 'center', justifyContent: 'center', padding: spacing.sm, backgroundColor: colors.background, borderWidth: 2, borderColor: 'transparent', borderRadius: radii.md },
  selectedOption: { borderColor: colors.gold, backgroundColor: colors.goldSoft },
  lockedOption: { opacity: 0.6 },
  optionEmoji: { color: colors.black, fontSize: 26 },
  optionText: { color: colors.text, fontSize: typography.caption, fontWeight: typography.semibold, textAlign: 'center', marginTop: spacing.xs },
  milestone: { color: colors.muted, fontSize: 11, textAlign: 'center', marginTop: 2 },
  restNote: { color: colors.muted, fontSize: typography.caption, lineHeight: 18, marginTop: spacing.md },
  error: { color: colors.redText, fontSize: typography.small, marginTop: spacing.sm },
});
