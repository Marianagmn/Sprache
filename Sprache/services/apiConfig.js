/**
 * Decide de dónde salen los datos de la app.
 *
 * - Por defecto la app usa la API de Sprache, que guarda cuentas y progreso en la base de datos
 *   (Firestore o H2 según el servidor). `EXPO_PUBLIC_API_URL` indica dónde está.
 * - `EXPO_PUBLIC_DATA_MODE=local` activa la demo sin servidor (datos solo en el dispositivo);
 *   se usa para pruebas E2E y demostraciones, no para usuarios reales.
 */
export const DEFAULT_API_URL = 'http://localhost:8080/api';

const LOCAL_HOSTS = /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|\[::1\])(:\d+)?(\/|$)/i;

export function resolveApiConfig({ apiUrl, dataMode, production = false } = {}) {
  if (String(dataMode || '').trim().toLowerCase() === 'local') {
    // La demo guarda cuentas y contraseñas (con hash) en el almacenamiento normal del dispositivo.
    // Vale para pruebas; una versión publicada nunca debe guardar credenciales ahí.
    return {
      mode: 'local',
      baseUrl: '',
      error: production ? 'La demo local no está disponible en producción. Quita EXPO_PUBLIC_DATA_MODE=local.' : null,
    };
  }
  const baseUrl = String(apiUrl || '').trim().replace(/\/+$/, '') || DEFAULT_API_URL;
  if (!/^https?:\/\//i.test(baseUrl)) {
    return { mode: 'remote', baseUrl, error: 'EXPO_PUBLIC_API_URL debe empezar por http:// o https://.' };
  }
  // En producción las credenciales y el token nunca viajan sin cifrar.
  if (production && !/^https:\/\//i.test(baseUrl) && !LOCAL_HOSTS.test(baseUrl)) {
    return { mode: 'remote', baseUrl, error: 'La API debe usar HTTPS en producción. Revisa EXPO_PUBLIC_API_URL.' };
  }
  return { mode: 'remote', baseUrl, error: null };
}
