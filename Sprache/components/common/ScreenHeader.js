import React from 'react';
import { Text, StyleSheet, View, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import BrandLogo from './BrandLogo';
import { colors, spacing, typography } from '../../theme';

export default function ScreenHeader({ title, subtitle, style, titleStyle, subtitleStyle, showBack = false, onBack }) {
	return (
		<View style={[styles.container, style]}>
			<View style={styles.titleRow}>
				{showBack && (
					<TouchableOpacity
						style={styles.backButton}
						onPress={onBack}
						accessibilityRole="button"
						accessibilityLabel="Volver a la pantalla anterior"
						hitSlop={6}
					>
						<Ionicons accessible={false} name="arrow-back" size={22} color={colors.black} />
					</TouchableOpacity>
				)}
				<Text style={[styles.title, titleStyle]} accessibilityRole="header">{title}</Text>
				<BrandLogo variant="tab" />
			</View>
			{subtitle && <Text style={[styles.subtitle, subtitleStyle]}>{subtitle}</Text>}
		</View>
	);
}

const styles = StyleSheet.create({
	container: { marginBottom: spacing.xl },
	titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
	backButton: { width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center', marginRight: spacing.xs },
	title: { flex: 1, fontSize: typography.title, fontWeight: typography.bold, color: colors.black, marginBottom: 4 },
	subtitle: { fontSize: typography.body, color: colors.muted }
});
