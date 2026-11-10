import * as Speech from 'expo-speech';
import { pickGermanVoice } from './voiceSelection.js';

export { pickGermanVoice };

let germanVoicePromise = null;

/**
 * Busca la voz alemana del dispositivo. Solo se memoriza cuando se encuentra: si no hay voz
 * (o el navegador todavía no cargó la lista) la siguiente llamada vuelve a consultar, de modo
 * que "Reintentar" funciona después de instalar o activar una voz.
 */
export function getGermanVoice({ refresh = false } = {}) {
  if (refresh) germanVoicePromise = null;
  if (!germanVoicePromise) {
    const request = Speech.getAvailableVoicesAsync()
      .then((voices) => {
        const voice = pickGermanVoice(voices);
        if (!voice && germanVoicePromise === request) germanVoicePromise = null;
        return voice;
      })
      .catch((error) => {
        if (germanVoicePromise === request) germanVoicePromise = null;
        throw error;
      });
    germanVoicePromise = request;
  }
  return germanVoicePromise;
}
