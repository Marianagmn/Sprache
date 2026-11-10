function normalizeLanguage(voice) {
  return (voice?.language || '').replace('_', '-').toLowerCase();
}

/** Prefiere alemán de Alemania; si no existe acepta otra variante (de-AT, de-CH) antes que nada. */
export function pickGermanVoice(voices = []) {
  const list = Array.isArray(voices) ? voices : [];
  return list.find((voice) => normalizeLanguage(voice) === 'de-de')
    || list.find((voice) => normalizeLanguage(voice).startsWith('de'))
    || null;
}
