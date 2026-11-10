import React, { useState } from 'react';
import { Text, StyleSheet, ScrollView, View, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import WelcomeHeader from '../components/home/WelcomeHeader';
import StreakBadge from '../components/home/StreakBadge';
import DailyGoalCard from '../components/home/DailyGoalCard';
import RecommendationCard from '../components/home/RecommendationCard';
import { getHomePracticeState } from '../services/homeService';
import { colors, spacing, typography } from '../theme';
import AppButton from '../components/common/AppButton';

export default function HomeScreen({ navigation }) {
  const { user } = useApp();
  const [moreOptionsVisible, setMoreOptionsVisible] = useState(false);
  const practice = getHomePracticeState(user);
  const failedWordsLesson = practice.failedWordsLesson;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        
        <WelcomeHeader name={user.name} level={user.level} motivation={user.motivation} greeting="Hola">
          <View style={styles.headerBadges}>
            <StreakBadge days={user.streak} />
            <Text style={styles.daysLearned}>
              {user.totalLearningDays === 1 ? '1 día aprendido' : `${user.totalLearningDays || 0} días aprendidos`}
            </Text>
          </View>
        </WelcomeHeader>

        <DailyGoalCard completedSeconds={user.todaySeconds || 0} goal={user.dailyGoal} unit="min" />

        <Text style={styles.sectionTitle} accessibilityRole="header">
          {practice.kind === 'resume'
            ? 'Retoma tu lección'
            : practice.kind === 'spaced-review'
              ? 'Tu repaso pendiente'
              : practice.kind === 'learning-path'
                ? `Continúa tu ruta · ${practice.lesson?.levelCode || user.level?.replace('Nivel ', '') || 'A1'}`
                : 'Tu siguiente práctica'}
        </Text>
        <RecommendationCard
          title={practice.title}
          description={practice.description}
          time={practice.time}
          iconName={practice.iconName}
          onPress={() => navigation.navigate('Lesson', practice.navigationParams)}
        />

        {failedWordsLesson && (
          <View>
            <Text style={styles.sectionTitle} accessibilityRole="header">Repaso opcional</Text>
            <RecommendationCard
              title="Practica tus errores"
              description={`Tienes ${failedWordsLesson.questions.length} ${failedWordsLesson.questions.length === 1 ? 'palabra' : 'palabras'} para reforzar.`}
              time=""
              iconName="refresh"
              onPress={() => navigation.navigate('Lesson', {
                activityId: failedWordsLesson.activityId,
                reviewLesson: failedWordsLesson,
              })}
            />
          </View>
        )}

        <TouchableOpacity
          style={styles.moreOptionsToggle}
          onPress={() => setMoreOptionsVisible((visible) => !visible)}
          accessibilityRole="button"
          accessibilityLabel={moreOptionsVisible ? 'Ocultar otras formas de aprender' : 'Mostrar otras formas de aprender'}
          accessibilityState={{ expanded: moreOptionsVisible }}
        >
          <Text style={styles.moreOptionsText}>{moreOptionsVisible ? 'Otras formas de aprender' : 'Más formas de aprender'}</Text>
          <Ionicons accessible={false} name={moreOptionsVisible ? 'chevron-up' : 'chevron-down'} size={20} color={colors.black} />
        </TouchableOpacity>
        {moreOptionsVisible && (
          <View style={styles.moreOptionsContent}>
            <Text style={styles.learningDescription}>
              Explora lecturas, gramática y pronunciación cuando te apetezca.
            </Text>
            <View style={styles.learningActions}>
              <AppButton title="Lecturas" onPress={() => navigation.navigate('Lecturas')} />
              <AppButton title="Teoría del alemán" onPress={() => navigation.navigate('Teoría')} />
              <AppButton title="Pronunciación" onPress={() => navigation.navigate('Pronunciación')} />
            </View>
          </View>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: 20 },
  sectionTitle: { fontSize: typography.subtitle, fontWeight: typography.semibold, color: colors.black, marginBottom: spacing.lg },
  moreOptionsToggle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: spacing.sm, marginBottom: spacing.sm },
  moreOptionsText: { color: colors.black, fontSize: typography.body, fontWeight: typography.semibold },
  moreOptionsContent: { marginBottom: spacing.xl },
  learningDescription: { color: colors.muted, fontSize: typography.small, lineHeight: 21, marginBottom: spacing.md },
  learningActions: { gap: spacing.sm, marginBottom: spacing.xl },
  headerBadges: { alignItems: 'flex-end', gap: spacing.xs },
  daysLearned: { color: colors.muted, fontSize: typography.caption, textAlign: 'right' },
});