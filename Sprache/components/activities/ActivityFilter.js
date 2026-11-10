import React from 'react';
import { ScrollView, Text, TouchableOpacity, StyleSheet, View } from 'react-native';
import { colors, radii } from '../../theme';

export default function ActivityFilter({ activeFilter = 'Todos', onChange, activeCategory = 'Todos', onCategoryChange }) {
  const levelFilters = [
    { value: 'Todos', label: 'Todos los niveles' },
    { value: 'A1', label: 'A1 · Inicial' },
    { value: 'A2', label: 'A2 · Elemental' },
    { value: 'B1', label: 'B1 · Intermedio' },
    { value: 'B2', label: 'B2 · Intermedio Alto' },
  ];
  const categoryFilters = [
    { value: 'Todos', label: 'Todas' },
    { value: 'Vocabulario', label: 'Vocabulario' },
    { value: 'Lectura', label: 'Lectura' },
    { value: 'Gramática', label: 'Gramática' },
    { value: 'Escucha', label: 'Escucha' },
    { value: 'Escritura', label: 'Escritura' },
    { value: 'Práctica', label: 'Práctica' },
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
              accessibilityState={{ selected: isActive }}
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
                accessibilityLabel={`Filtrar por categoría: ${filter.label}`}
                accessibilityState={{ selected: isActive }}
              >
                <Text style={[styles.filterText, isActive ? styles.activeText : styles.inactiveText]}>
                  {filter.label}
                </Text>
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