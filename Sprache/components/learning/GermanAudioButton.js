import React, { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Speech from 'expo-speech';
import { colors, radii, spacing, typography } from '../../theme';
import { getGermanVoice } from '../../services/germanVoiceService';

export default function GermanAudioButton({ text, label = 'Escuchar', compact = false, onPlaybackStart }) {
  const [voice, setVoice] = useState(null);
  const [voiceLoaded, setVoiceLoaded] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState('');
  const playbackId = useRef(0);
  const speakingRef = useRef(false);

  const mounted = useRef(true);

  const loadVoice = (refresh = false) => {
    setError('');
    return getGermanVoice({ refresh })
      .then((germanVoice) => {
        if (mounted.current) setVoice(germanVoice);
      })
      .catch((speechError) => {
        console.error('No se pudieron consultar las voces alemanas disponibles.', speechError);
        if (mounted.current) setError('No se pudo comprobar si hay una voz alemana disponible.');
      })
      .finally(() => {
        if (mounted.current) setVoiceLoaded(true);
      });
  };

  useEffect(() => {
    mounted.current = true;
    loadVoice();

    return () => {
      mounted.current = false;
      playbackId.current += 1;
      if (speakingRef.current) {
        Speech.stop().catch((speechError) => {
          console.error('No se pudo detener la pronunciación al cerrar el audio.', speechError);
        });
      }
    };
  }, []);

  const play = async () => {
    if (isSpeaking) {
      playbackId.current += 1;
      setIsSpeaking(false);
      speakingRef.current = false;
      try {
        await Speech.stop();
      } catch (speechError) {
        console.error('No se pudo detener la pronunciación alemana.', speechError);
        setError('No se pudo detener el audio. Inténtalo de nuevo.');
      }
      return;
    }

    if (!text?.trim() || !voice) return;
    setError('');
    const currentPlaybackId = playbackId.current + 1;
    playbackId.current = currentPlaybackId;

    try {
      await Speech.stop();
      if (playbackId.current !== currentPlaybackId) return;
      setIsSpeaking(true);
      speakingRef.current = true;
      Speech.speak(text, {
        language: 'de-DE',
        voice: voice.identifier,
        rate: 0.9,
        onStart: () => {
          if (playbackId.current === currentPlaybackId) onPlaybackStart?.();
        },
        onDone: () => {
          if (playbackId.current === currentPlaybackId) {
            setIsSpeaking(false);
            speakingRef.current = false;
          }
        },
        onStopped: () => {
          if (playbackId.current === currentPlaybackId) {
            setIsSpeaking(false);
            speakingRef.current = false;
          }
        },
        onError: (speechError) => {
          if (playbackId.current === currentPlaybackId) {
            setIsSpeaking(false);
            speakingRef.current = false;
            console.error('No se pudo reproducir la pronunciación alemana.', speechError);
            setError('No se pudo reproducir el audio en este dispositivo.');
          }
        },
      });
    } catch (speechError) {
      console.error('No se pudo iniciar la pronunciación alemana.', speechError);
      setIsSpeaking(false);
      speakingRef.current = false;
      setError('No se pudo iniciar el audio en este dispositivo.');
    }
  };

  if (!voiceLoaded) return null;

  if (!voice) {
    if (compact) return null;
    return (
      <View style={styles.unavailableBox}>
        <Text style={styles.unavailable} accessibilityRole="text">
          {error || 'No hay una voz alemana disponible. Instálala o actívala en los ajustes de voz del dispositivo; puedes seguir con el texto mientras tanto.'}
        </Text>
        <TouchableOpacity
          style={styles.retry}
          onPress={() => loadVoice(true)}
          accessibilityRole="button"
          accessibilityLabel="Reintentar cargar la voz alemana"
        >
          <Ionicons accessible={false} name="refresh" size={16} color={colors.black} />
          <Text style={styles.label}>Reintentar</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <>
      <TouchableOpacity
        style={[styles.button, compact && styles.compact]}
        onPress={play}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`${isSpeaking ? 'Detener' : label}: ${text}`}
        accessibilityState={{ selected: isSpeaking }}
      >
        <Ionicons accessible={false} name={isSpeaking ? 'stop' : 'volume-medium'} size={compact ? 16 : 18} color={colors.black} />
        {!compact && <Text style={styles.label}>{isSpeaking ? 'Detener' : label}</Text>}
      </TouchableOpacity>
      {!!error && <Text style={styles.error} accessibilityRole="alert">{error} Toca el botón para reintentar.</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  unavailableBox: { alignItems: 'flex-start', marginVertical: spacing.sm },
  retry: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border, marginTop: spacing.sm },
  button: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: colors.goldSoft },
  compact: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
  label: { color: colors.black, fontSize: typography.small, fontWeight: typography.bold, marginLeft: spacing.xs },
  unavailable: { color: colors.muted, fontSize: typography.caption, lineHeight: 18, marginVertical: spacing.xs },
  error: { color: colors.redText, fontSize: typography.caption, marginTop: spacing.xs },
});
