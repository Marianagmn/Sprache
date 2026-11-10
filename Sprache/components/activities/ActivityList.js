import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Text } from 'react-native';
import ActivityCard from './ActivityCard';
import { filterActivitiesByLevelAndCategory, getActivities } from '../../services/activityService';
import EmptyState from '../common/EmptyState';
import Loading from '../common/Loading';
import { api, isRemoteApiConfigured } from '../../services/apiService';
import { colors, spacing, typography } from '../../theme';

export default function ActivityList({ onActivityPress, levelCode = 'Todos', category = 'Todos' }) {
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
    const activitiesByLevel = activities.reduce((groups, activity) => {
        const level = activity.levelCode || 'Otros';
        groups[level] = groups[level] || {};
        const topic = activity.topic || 'Otros';
        groups[level][topic] = [...(groups[level][topic] || []), activity];
        return groups;
    }, {});
    const levelLabels = { A1: 'A1 · Inicial', A2: 'A2 · Elemental', B1: 'B1 · Intermedio', B2: 'B2 · Intermedio Alto' };

    return (
        <View style={styles.container}>
            {activities.length === 0 ? (
                <EmptyState
                    title="No hay lecciones en este nivel"
                    message="Puedes elegir otro nivel para seguir explorando."
                />
            ) : Object.entries(activitiesByLevel).map(([level, topics]) => (
                <View key={level}>
                    {levelCode === 'Todos' && (
                        <Text style={styles.levelTitle} accessibilityRole="header">
                            {levelLabels[level] || level}
                        </Text>
                    )}
                    {Object.entries(topics).map(([topic, topicActivities]) => (
                        <View key={`${level}-${topic}`}>
                            <Text style={styles.topicTitle} accessibilityRole="header">{topic}</Text>
                            {topicActivities.map((activity) => (
                                <ActivityCard
                                    key={activity.id}
                                    title={activity.title}
                                    description={activity.description}
                                    time={activity.time}
                                    iconName={activity.iconName}
                                    levelCode={activity.levelCode}
                                    category={activity.category}
                                    onPress={() => onActivityPress?.(activity)}
                                />
                            ))}
                        </View>
                    ))}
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
    topicTitle: {
        color: colors.black,
        fontSize: typography.subtitle,
        fontWeight: typography.semibold,
        marginTop: spacing.md,
        marginBottom: spacing.md,
    },
});