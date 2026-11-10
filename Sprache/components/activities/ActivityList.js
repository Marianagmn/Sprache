import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MotionPressable from '../common/MotionPressable';
import ActivityCard from './ActivityCard';
import { filterActivitiesByLevelAndCategory, getActivities, groupActivitiesByCategory } from '../../services/activityService';
import EmptyState from '../common/EmptyState';
import Loading from '../common/Loading';
import { api, isRemoteApiConfigured } from '../../services/apiService';
import { colors, spacing, typography } from '../../theme';

const COLLAPSED_COUNT = 5;
const LEVEL_ORDER = ['A1', 'A2', 'B1', 'B2'];

export default function ActivityList({ onActivityPress, levelCode = 'Todos', category = 'Todos', completedIds = new Set() }) {
    const [expandedGroups, setExpandedGroups] = useState({});
    const [remoteActivities, setRemoteActivities] = useState(isRemoteApiConfigured ? [] : null);
    const [isLoading, setIsLoading] = useState(isRemoteApiConfigured);
    const [loadError, setLoadError] = useState('');
    const [retryCount, setRetryCount] = useState(0);

    useEffect(() => {
        if (!isRemoteApiConfigured) return undefined;
        let isActive = true;
        setIsLoading(true);
        setLoadError('');
        api.get(`/activities?level=${encodeURIComponent(levelCode)}&category=${encodeURIComponent(category)}`)
            .then((items) => {
                if (isActive) setRemoteActivities(items);
            })
            .catch((error) => {
                console.error('No se pudieron cargar las actividades remotas.', error);
                if (isActive) setLoadError('No pudimos cargar las actividades. Revisa tu conexión e inténtalo de nuevo.');
            })
            .finally(() => {
                if (isActive) setIsLoading(false);
            });
        return () => {
            isActive = false;
        };
    }, [levelCode, category, retryCount]);

    if (isLoading) {
        return <Loading message="Cargando actividades..." />;
    }

    if (loadError) {
        return (
            <EmptyState
                title="Actividades no disponibles"
                message={loadError}
                actionLabel="Reintentar"
                onAction={() => setRetryCount((current) => current + 1)}
            />
        );
    }

    const activities = filterActivitiesByLevelAndCategory(
        isRemoteApiConfigured ? remoteActivities || [] : getActivities(),
        levelCode,
        category,
    );
    const levels = [...new Set(activities.map((activity) => activity.levelCode || 'Otros'))]
        .sort((left, right) => (
            (LEVEL_ORDER.indexOf(left) + 1 || LEVEL_ORDER.length + 1) - (LEVEL_ORDER.indexOf(right) + 1 || LEVEL_ORDER.length + 1)
        ));
    const levelLabels = { A1: 'A1 · Inicial', A2: 'A2 · Elemental', B1: 'B1 · Intermedio', B2: 'B2 · Intermedio Alto' };

    return (
        <View style={styles.container}>
            {activities.length === 0 ? (
                <EmptyState
                    title="No hay lecciones con estos filtros"
                    message="Prueba con otro nivel u otra categoría para seguir explorando."
                />
            ) : levels.map((level) => (
                <View key={level}>
                    {levelCode === 'Todos' && (
                        <Text style={styles.levelTitle} accessibilityRole="header">
                            {levelLabels[level] || level}
                        </Text>
                    )}
                    {groupActivitiesByCategory(
                        activities.filter((activity) => (activity.levelCode || 'Otros') === level),
                        completedIds,
                    ).map((group) => {
                        const groupKey = `${level}-${group.value}`;
                        // Con una sola categoría filtrada no hace falta plegar: se muestra todo.
                        const collapsible = category === 'Todos' && group.activities.length > COLLAPSED_COUNT;
                        const expanded = !collapsible || Boolean(expandedGroups[groupKey]);
                        const visible = expanded ? group.activities : group.activities.slice(0, COLLAPSED_COUNT);
                        return (
                            <View key={groupKey} style={styles.group}>
                                <View style={styles.groupHeader}>
                                    <Ionicons accessible={false} name={group.iconName} size={20} color={colors.black} />
                                    <Text style={styles.groupTitle} accessibilityRole="header">{group.label}</Text>
                                    <Text
                                        style={styles.groupCount}
                                        accessibilityLabel={`${group.completedCount} de ${group.activities.length} completadas`}
                                    >
                                        {group.completedCount}/{group.activities.length}
                                    </Text>
                                </View>
                                {visible.map((activity) => (
                                    <ActivityCard
                                        key={activity.id}
                                        title={activity.title}
                                        description={activity.description}
                                        time={activity.time}
                                        iconName={activity.iconName}
                                        levelCode={activity.levelCode}
                                        category={activity.category}
                                        topic={activity.topic}
                                        completed={completedIds.has(activity.id)}
                                        onPress={() => onActivityPress?.(activity)}
                                    />
                                ))}
                                {collapsible && (
                                    <MotionPressable
                                        style={styles.showMore}
                                        onPress={() => setExpandedGroups((current) => ({ ...current, [groupKey]: !expanded }))}
                                        accessibilityRole="button"
                                        accessibilityState={{ expanded }}
                                        accessibilityLabel={expanded
                                            ? `Mostrar menos lecciones de ${group.label}`
                                            : `Mostrar las ${group.activities.length} lecciones de ${group.label}`}
                                    >
                                        <Text style={styles.showMoreText}>
                                            {expanded ? 'Mostrar menos' : `Ver las ${group.activities.length} lecciones`}
                                        </Text>
                                        <Ionicons accessible={false} name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.black} />
                                    </MotionPressable>
                                )}
                            </View>
                        );
                    })}
                </View>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        paddingBottom: spacing.xl,
    },
    levelTitle: {
        color: colors.black,
        fontSize: typography.title,
        fontWeight: typography.bold,
        marginTop: spacing.md,
        marginBottom: spacing.sm,
    },
    group: {
        marginBottom: spacing.lg,
    },
    groupHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        marginBottom: spacing.md,
    },
    groupTitle: {
        flex: 1,
        color: colors.black,
        fontSize: typography.subtitle,
        fontWeight: typography.semibold,
    },
    groupCount: {
        color: colors.muted,
        fontSize: typography.small,
        fontWeight: typography.semibold,
    },
    showMore: {
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.xs,
    },
    showMoreText: {
        color: colors.black,
        fontSize: typography.small,
        fontWeight: typography.semibold,
    },
});
