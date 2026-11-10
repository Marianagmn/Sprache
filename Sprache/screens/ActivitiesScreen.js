import React, { useMemo, useState } from 'react';
import { StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import ActivityList from '../components/activities/ActivityList';
import ScreenHeader from '../components/common/ScreenHeader';
import ActivityFilter from '../components/activities/ActivityFilter';
import { getActivities, getCategoryCounts } from '../services/activityService';
import { colors } from '../theme';

export default function ActivitiesScreen({ navigation }) {
  const { user } = useApp();
  const [activeLevel, setActiveLevel] = useState(user.placementAssessment?.recommendedLevel || 'A1');
  const [activeCategory, setActiveCategory] = useState('Todos');
  const completedIds = useMemo(
    () => new Set((user.sessions || []).map((session) => session.activityId).filter(Boolean)),
    [user.sessions],
  );
  const categoryCounts = useMemo(() => getCategoryCounts(getActivities(), activeLevel), [activeLevel]);

  const handleLevelChange = (level) => {
    setActiveLevel(level);
    // Si la categoría elegida no existe en el nuevo nivel, se vuelve a "Todas" en vez de mostrar una lista vacía.
    if (activeCategory !== 'Todos' && !getCategoryCounts(getActivities(), level)[activeCategory]) {
      setActiveCategory('Todos');
    }
  };

  const handleActivityPress = (activity) => {
    navigation.navigate('Lesson', { activityId: activity.id });
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        <ScreenHeader
          title="Actividades"
          subtitle="Elige un nivel y una categoría. Lo pendiente aparece primero."
        />
        <ActivityFilter
          activeFilter={activeLevel}
          onChange={handleLevelChange}
          activeCategory={activeCategory}
          onCategoryChange={setActiveCategory}
          categoryCounts={categoryCounts}
        />
        <ActivityList
          levelCode={activeLevel}
          category={activeCategory}
          completedIds={completedIds}
          onActivityPress={handleActivityPress}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: 20 },
});