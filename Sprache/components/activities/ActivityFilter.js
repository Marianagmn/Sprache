import React from 'react';
import { ScrollView, Text, TouchableOpacity, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ACTIVITY_CATEGORIES } from '../../services/activityService';
import { colors, radii } from '../../theme';

export default function ActivityFilter({ activeFilter = 'Todos', onChange, activeCategory = 'Todos', onCategoryChange, categoryCounts = null }) {
  const levelFilters = [
    { value: 'Todos', label: 'Todos los niveles' },
    { value: 'A1', label: 'A1 · Inicial' },
    { value: 'A2', label: 'A2 · Elemental' },
    { value: 'B1', label: 'B1 · Intermedio' },
    { value: 'B2', label: 'B2 · Intermedio Alto' },
  ];
  // Mismo orden pedagógico que la lista; se ocultan las categorías sin lecciones en el nivel elegido.
  const categoryFilters = [
    { value: 'Todos', label: 'Todas', iconName: 'apps-outline' },
    ...ACTIVITY_CATEGORIES.filter((category) => (
      !categoryCounts || categoryCounts[category.value] > 0 || category.value === activeCategory
    )),
  ];

  return (
    <View style={styles.container}>
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {levelFilters.map((filter) => {
          const isActive = activeFilter === filter.value;
          
          return (
            <TouchableOpacity
              key={filter.value}
              style={[
                styles.filterChip,
                isActive ? styles.activeChip : styles.inactiveChip
              ]}
              onPress={() => onChange?.(filter.value)}
              activeOpacity={0.7}
              accessibilityRole="radio"
              accessibilityLabel={`Filtrar por nivel: ${filter.label}`}
              accessibilityState={{ selected: isActive, checked: isActive }}
              aria-checked={isActive}
            >
              <Text 
                style={[
                  styles.filterText,
                  isActive ? styles.activeText : styles.inactiveText
                ]}
              >
                {filter.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      {onCategoryChange && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          accessibilityLabel="Filtros por categoría"
        >
          {categoryFilters.map((filter) => {
            const isActive = activeCategory === filter.value;

            return (
              <TouchableOpacity
                key={filter.value}
                style={[styles.filterChip, isActive ? styles.activeChip : styles.inactiveChip]}
                onPress={() => onCategoryChange(filter.value)}
                activeOpacity={0.7}
                accessibilityRole="radio"
                accessibilityLabel={`Filtrar por categoría: ${filter.label}${categoryCounts && filter.value !== 'Todos' ? `, ${categoryCounts[filter.value] || 0} lecciones` : ''}`}
                accessibilityState={{ selected: isActive, checked: isActive }}
              aria-checked={isActive}
              >
                <View style={styles.chipContent}>
                  <Ionicons accessible={false} name={filter.iconName} size={16} color={isActive ? colors.black : colors.muted} />
                  <Text style={[styles.filterText, isActive ? styles.activeText : styles.inactiveText]}>
                    {filter.label}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 20, 
  },
  scrollContent: {
    paddingRight: 20,
    paddingBottom: 10,
  },
  chipContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filterChip: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
    borderRadius: radii.pill,
    marginRight: 12,
    borderWidth: 1,
  },
  activeChip: {
    backgroundColor: colors.gold,
    borderColor: colors.gold,
  },
  activeText: {
    color: colors.black,
    fontWeight: '600',
  },
  inactiveChip: {
    backgroundColor: 'transparent',
    borderColor: colors.border,
  },
  inactiveText: {
    color: colors.muted,
    fontWeight: '500',
  },
});