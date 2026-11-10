import { activities, getActivityById } from '../data/Activities.js';
import { LEARNING_LEVELS } from './learningPathService.js';

const PATH_ORDER = new Map(
  LEARNING_LEVELS.flatMap((level) => level.activityIds).map((activityId, index) => [activityId, index]),
);
const pathPosition = (activity) => PATH_ORDER.get(activity.id) ?? Number.MAX_SAFE_INTEGER;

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

/** Orden pedagógico de las categorías: primero palabras y estructura, luego comprensión y producción. */
export const ACTIVITY_CATEGORIES = [
  { value: 'Vocabulario', label: 'Vocabulario', iconName: 'chatbubble-ellipses-outline' },
  { value: 'Gramática', label: 'Gramática', iconName: 'construct-outline' },
  { value: 'Lectura', label: 'Lectura', iconName: 'book-outline' },
  { value: 'Escucha', label: 'Escucha', iconName: 'headset-outline' },
  { value: 'Escritura', label: 'Escritura', iconName: 'create-outline' },
  { value: 'Práctica', label: 'Retos', iconName: 'trophy-outline' },
];

export function getActivityMinutes(activity) {
  const match = typeof activity?.time === 'string' ? activity.time.match(/(\d+)\s*min/) : null;
  return match ? Number.parseInt(match[1], 10) : 10;
}

/** Cuántas actividades hay por categoría (para mostrar contadores y ocultar filtros vacíos). */
export function getCategoryCounts(activityList, levelCode = 'Todos') {
  const counts = Object.fromEntries(ACTIVITY_CATEGORIES.map((category) => [category.value, 0]));
  filterActivitiesByLevel(activityList, levelCode).forEach((activity) => {
    counts[activity.category] = (counts[activity.category] || 0) + 1;
  });
  return counts;
}

/**
 * Agrupa por categoría en orden pedagógico. Dentro de cada grupo van primero las pendientes,
 * después las lecciones de la ruta de aprendizaje en su orden y, por último, de menor a mayor
 * duración; así lo siguiente por hacer queda siempre arriba.
 */
export function groupActivitiesByCategory(activityList, completedIds = new Set()) {
  const known = ACTIVITY_CATEGORIES.map((category) => category.value);
  const extra = [...new Set(activityList.map((activity) => activity.category))]
    .filter((category) => category && !known.includes(category))
    .sort((left, right) => left.localeCompare(right, 'es'));
  return [...ACTIVITY_CATEGORIES, ...extra.map((value) => ({ value, label: value, iconName: 'ellipse-outline' }))]
    .map((category) => {
      const items = activityList
        .map((activity, index) => ({ activity, index }))
        .filter(({ activity }) => activity.category === category.value)
        .sort((left, right) => (
          Number(completedIds.has(left.activity.id)) - Number(completedIds.has(right.activity.id))
          || pathPosition(left.activity) - pathPosition(right.activity)
          || getActivityMinutes(left.activity) - getActivityMinutes(right.activity)
          || left.index - right.index
        ))
        .map(({ activity }) => activity);
      return {
        ...category,
        activities: items,
        completedCount: items.filter((activity) => completedIds.has(activity.id)).length,
      };
    })
    .filter((group) => group.activities.length > 0);
}

/**
 * Recomienda la actividad menos practicada. Con `availableMinutes` solo considera las que caben
 * en ese tiempo, y con `levelCode` se queda en el nivel del usuario. Si nada cabe, devuelve la más
 * corta disponible y lo indica con `fitsAvailableTime: false` para que la interfaz no lo oculte.
 */
export function getRecommendedActivity(sessions = [], availableMinutes = null, { levelCode = null } = {}) {
  const activityCounts = new Map();
  const lastCompleted = new Map();
  (Array.isArray(sessions) ? sessions : []).forEach((session) => {
    activityCounts.set(session.activityId, (activityCounts.get(session.activityId) || 0) + 1);
    const completedAt = new Date(session.completedAt).getTime();
    const previous = lastCompleted.get(session.activityId) ?? 0;
    lastCompleted.set(session.activityId, Math.max(previous, Number.isFinite(completedAt) ? completedAt : 0));
  });

  const levelActivities = levelCode ? activities.filter((activity) => activity.levelCode === levelCode) : [];
  const pool = levelActivities.length ? levelActivities : [...activities];
  const hasLimit = Number.isFinite(availableMinutes) && availableMinutes > 0;
  const fitting = hasLimit ? pool.filter((activity) => getActivityMinutes(activity) <= availableMinutes) : pool;

  if (hasLimit && fitting.length === 0) {
    const shortest = [...pool].sort((left, right) => getActivityMinutes(left) - getActivityMinutes(right))[0];
    return shortest ? { ...shortest, fitsAvailableTime: false } : getActivityById('vocabulary');
  }

  const recommended = [...fitting].sort((left, right) => (
    (activityCounts.get(left.id) || 0) - (activityCounts.get(right.id) || 0)
    || (lastCompleted.get(left.id) || 0) - (lastCompleted.get(right.id) || 0)
  ))[0] ?? getActivityById('vocabulary');
  return hasLimit ? { ...recommended, fitsAvailableTime: true } : recommended;
}
