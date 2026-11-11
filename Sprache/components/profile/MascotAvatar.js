import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MASCOT_ACCESSORIES } from '../../services/mascotRewardsService';
import { colors } from '../../theme';

/**
 * Osito Sprache dibujado con vistas (sin emojis ni imágenes) para que se vea igual en
 * Android, iOS y web, y para que los accesorios encajen siempre en su sitio.
 * Todas las medidas se expresan sobre un lienzo de 160 × 190 y se escalan con `size`.
 */
const CANVAS_WIDTH = 160;
const CANVAS_HEIGHT = 190;
const TOP = 16; // margen superior para la corona

const FUR = '#B8773A';
const FUR_DARK = '#8F5A28';
const FUR_LIGHT = '#F4DDB8';
const INK = '#2B1A0C';
const BLUSH = '#F2A0A0';

const SIZES = { compact: 64, medium: 104, large: 168 };

export default function MascotAvatar({ mascot = {}, mood = 'happy', size = 'large', compact = false, style }) {
  const width = typeof size === 'number' ? size : SIZES[compact ? 'compact' : size] || SIZES.large;
  const unit = width / CANVAS_WIDTH;
  const px = (value) => value * unit;
  const line = (value) => Math.max(1, Math.round(value * unit));
  /** Caja posicionada en coordenadas del lienzo. */
  const box = (left, top, boxWidth, boxHeight, extra) => [
    styles.part,
    { left: px(left), top: px(top + TOP), width: px(boxWidth), height: px(boxHeight) },
    extra,
  ];
  const round = (left, top, diameter, extra) => box(left, top, diameter, diameter, [{ borderRadius: px(diameter) }, extra]);

  const unlockedIds = new Set(mascot.unlockedAccessoryIds || []);
  const worn = new Set(
    Object.values(mascot.selectedAccessories || {}).filter((id) => id && unlockedIds.has(id)),
  );
  const wornLabels = MASCOT_ACCESSORIES.filter((item) => worn.has(item.id)).map((item) => item.label.toLowerCase());
  const coversEyes = worn.has('sunglasses');

  const eye = (left) => {
    if (mood === 'sleepy') {
      return <View key={left} style={box(left - 2, 53, 14, 3, { backgroundColor: INK, borderRadius: px(2) })} />;
    }
    if (mood === 'celebrating') {
      return (
        <View
          key={left}
          style={box(left - 2, 48, 14, 9, {
            borderTopWidth: line(3),
            borderLeftWidth: line(3),
            borderRightWidth: line(3),
            borderColor: INK,
            borderTopLeftRadius: px(9),
            borderTopRightRadius: px(9),
          })}
        />
      );
    }
    return (
      <View key={left} style={round(left, 49, 10, { backgroundColor: INK })}>
        <View style={{ position: 'absolute', left: px(2), top: px(1.5), width: px(3), height: px(3), borderRadius: px(3), backgroundColor: colors.white }} />
      </View>
    );
  };

  return (
    <View
      style={[{ width, height: px(CANVAS_HEIGHT) }, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Osito Sprache${wornLabels.length ? ` con ${wornLabels.join(', ')}` : ''}`}
    >
      <View style={[styles.part, { left: px(8), top: px(TOP + 8), width: px(144), height: px(156), borderRadius: px(78), backgroundColor: colors.goldSoft }]} />

      {worn.has('backpack') && (
        <View style={box(22, 96, 116, 58, { backgroundColor: colors.mascotGreen, borderRadius: px(18) })} />
      )}

      {/* Orejas */}
      <View style={round(24, 6, 36, { backgroundColor: FUR })} />
      <View style={round(100, 6, 36, { backgroundColor: FUR })} />
      <View style={round(33, 15, 18, { backgroundColor: FUR_LIGHT })} />
      <View style={round(109, 15, 18, { backgroundColor: FUR_LIGHT })} />

      {/* Pies, cuerpo y barriga */}
      <View style={box(40, 152, 34, 22, { backgroundColor: FUR_DARK, borderRadius: px(11) })} />
      <View style={box(86, 152, 34, 22, { backgroundColor: FUR_DARK, borderRadius: px(11) })} />
      <View style={box(36, 90, 88, 76, { backgroundColor: FUR, borderRadius: px(36) })} />
      <View style={box(55, 110, 50, 48, { backgroundColor: FUR_LIGHT, borderRadius: px(24) })} />

      {worn.has('shirt') && (
        <View style={box(36, 100, 88, 50, { borderRadius: px(18), overflow: 'hidden' })}>
          <View style={{ flex: 1, backgroundColor: colors.black }} />
          <View style={{ flex: 1, backgroundColor: colors.red }} />
          <View style={{ flex: 1, backgroundColor: colors.gold }} />
        </View>
      )}
      {worn.has('backpack') && (
        <>
          <View style={box(46, 98, 8, 44, { backgroundColor: colors.mascotGreenDark, borderRadius: px(4) })} />
          <View style={box(106, 98, 8, 44, { backgroundColor: colors.mascotGreenDark, borderRadius: px(4) })} />
        </>
      )}

      {/* Brazos: levantados cuando celebra */}
      <View style={box(20, mood === 'celebrating' ? 80 : 100, 24, 46, { backgroundColor: FUR, borderRadius: px(12), transform: [{ rotate: mood === 'celebrating' ? '-40deg' : '18deg' }] })} />
      <View style={box(116, mood === 'celebrating' ? 80 : 100, 24, 46, { backgroundColor: FUR, borderRadius: px(12), transform: [{ rotate: mood === 'celebrating' ? '40deg' : '-18deg' }] })} />

      {/* Cabeza y cara */}
      <View style={box(28, 14, 104, 90, { backgroundColor: FUR, borderRadius: px(46) })} />
      {mood !== 'sleepy' && (
        <>
          <View style={round(40, 64, 14, { backgroundColor: BLUSH, opacity: 0.7 })} />
          <View style={round(106, 64, 14, { backgroundColor: BLUSH, opacity: 0.7 })} />
        </>
      )}
      <View style={box(57, 60, 46, 34, { backgroundColor: FUR_LIGHT, borderRadius: px(17) })} />
      <View style={box(72, 64, 16, 11, { backgroundColor: INK, borderRadius: px(6) })} />
      <View
        style={box(mood === 'sleepy' ? 75 : 71, 77, mood === 'sleepy' ? 10 : 18, mood === 'sleepy' ? 3 : 9, mood === 'sleepy'
          ? { backgroundColor: INK, borderRadius: px(2) }
          : {
            borderBottomWidth: line(3),
            borderLeftWidth: line(2),
            borderRightWidth: line(2),
            borderColor: INK,
            borderBottomLeftRadius: px(9),
            borderBottomRightRadius: px(9),
          })}
      />
      {!coversEyes && [56, 94].map(eye)}

      {worn.has('glasses') && !coversEyes && (
        <>
          <View style={round(48, 41, 26, { borderWidth: line(3), borderColor: INK })} />
          <View style={round(86, 41, 26, { borderWidth: line(3), borderColor: INK })} />
          <View style={box(73, 52, 14, 3, { backgroundColor: INK })} />
        </>
      )}
      {coversEyes && (
        <>
          <View style={box(44, 44, 32, 20, { backgroundColor: INK, borderRadius: px(8) })} />
          <View style={box(84, 44, 32, 20, { backgroundColor: INK, borderRadius: px(8) })} />
          <View style={box(74, 49, 12, 4, { backgroundColor: INK })} />
          <View style={box(50, 48, 10, 3, { backgroundColor: colors.white, opacity: 0.5, borderRadius: px(2) })} />
        </>
      )}

      {worn.has('scarf') && (
        <>
          <View style={box(44, 96, 72, 15, { backgroundColor: colors.red, borderRadius: px(8) })} />
          <View style={box(92, 104, 15, 30, { backgroundColor: colors.redText, borderRadius: px(6) })} />
        </>
      )}
      {worn.has('bowtie') && (
        <>
          <View style={box(60, 95, 0, 0, { borderTopWidth: px(10), borderBottomWidth: px(10), borderLeftWidth: px(18), borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: colors.red })} />
          <View style={box(82, 95, 0, 0, { borderTopWidth: px(10), borderBottomWidth: px(10), borderRightWidth: px(18), borderTopColor: 'transparent', borderBottomColor: 'transparent', borderRightColor: colors.red })} />
          <View style={round(74, 99, 12, { backgroundColor: colors.redText })} />
        </>
      )}

      {worn.has('cap') && (
        <>
          <View style={box(40, 4, 80, 34, { backgroundColor: colors.red, borderTopLeftRadius: px(40), borderTopRightRadius: px(40) })} />
          <View style={box(88, 30, 52, 10, { backgroundColor: colors.redText, borderRadius: px(5) })} />
          <View style={round(76, 0, 8, { backgroundColor: colors.gold })} />
        </>
      )}
      {worn.has('crown') && (
        <>
          {[52, 71, 90].map((left) => (
            <View
              key={left}
              style={box(left, -12, 0, 0, {
                borderLeftWidth: px(9),
                borderRightWidth: px(9),
                borderBottomWidth: px(18),
                borderLeftColor: 'transparent',
                borderRightColor: 'transparent',
                borderBottomColor: colors.gold,
              })}
            />
          ))}
          <View style={box(52, 5, 56, 14, { backgroundColor: colors.gold, borderRadius: px(3) })} />
          <View style={round(76, 8, 8, { backgroundColor: colors.red })} />
        </>
      )}

      {worn.has('star') && (
        <View style={[styles.part, { left: px(112), top: px(TOP + 106) }]}>
          <Ionicons accessible={false} name="star" size={px(30)} color={colors.gold} />
        </View>
      )}
      {mood === 'sleepy' && (
        <View style={[styles.part, { left: px(126), top: px(TOP + 2) }]}>
          <Ionicons accessible={false} name="moon" size={px(20)} color={colors.muted} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  part: { position: 'absolute' },
});
