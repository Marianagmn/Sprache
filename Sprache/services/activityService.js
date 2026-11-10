import { activities, getActivityById } from '../data/Activities.js';

export function getActivities() {
  return [...activities];
}

export function filterActivities(activityList, category = 'Todos') {
  if (category === 'Todos') {
    return activityList;
  }

  return activityList.filter((activity) => activity.category === category);
}

export function filterActivitiesByLevel(activityList, levelCode = 'Todos') {
  if (levelCode === 'Todos') {
    return activityList;
  }

  return activityList.filter((activity) => activity.levelCode === levelCode);
}

export function filterActivitiesByLevelAndCategory(activityList, levelCode = 'Todos', category = 'Todos') {
  return filterActivities(
    filterActivitiesByLevel(activityList, levelCode),
    category,
  );
}

export function getRecommendedActivity(sessions = [], availableMinutes = null) {
  const activityCounts = new Map();
  const lastCompleted = new Map();

  sessions.forEach((session) => {
    activityCounts.set(session.activityId, (activityCounts.get(session.activityId) || 0) + 1);
    const completedAt = new Date(session.completedAt).getTime();
    const previous = lastCompleted.get(session.activityId) ?? 0;
    lastCompleted.set(session.activityId, Math.max(previous, Number.isFinite(completedAt) ? completedAt : 0));
  });

  // Filtrar actividades que caben en el tiempo disponible si se especifica
  let filteredActivities = [...activities];
  if (availableMinutes !== null && availableMinutes > 0) {
    filteredActivities = filteredActivities.filter((activity) => {
      // Extraer duración del campo time si estimatedMinutes no existe
      const timeMatch = activity.time?.match(/(\d+)\s*min/);
      const estimatedDuration = timeMatch ? parseInt(timeMatch[1]) : 10; // Default 10 min
      return estimatedDuration <= availableMinutes;
    });
  }

  // Si no hay actividades que quepan, usar la más corta disponible
  if (filteredActivities.length === 0 && availableMinutes !== null) {
    const shortestActivity = [...activities].sort((a, b) => {
      const timeMatchA = a.time?.match(/(\d+)\s*min/);
      const timeMatchB = b.time?.match(/(\d+)\s*min/);
      const durationA = timeMatchA ? parseInt(timeMatchA[1]) : 10;
      const durationB = timeMatchB ? parseInt(timeMatchB[1]) : 10;
      return durationA - durationB;
    })[0];
    return shortestActivity ?? getActivityById('vocabulary');
  }

  return filteredActivities.sort((left, right) => {
    const countDifference = (activityCounts.get(left.id) || 0) - (activityCounts.get(right.id) || 0);
    if (countDifference !== 0) {
      return countDifference;
    }
    return (lastCompleted.get(left.id) || 0) - (lastCompleted.get(right.id) || 0);
  })[0] ?? getActivityById('vocabulary');
}