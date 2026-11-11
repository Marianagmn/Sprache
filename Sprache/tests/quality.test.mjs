import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { colors } from '../theme.js';
import { DATA_INVENTORY, DERIVED_FIELDS, PRIVACY_COMMITMENTS, PRIVACY_UPDATED_AT, USER_RIGHTS } from '../data/privacy.js';
import { initialUser } from '../data/user.js';
import { resolveApiConfig } from '../services/apiConfig.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');
const sourceFiles = (directory) => readdirSync(join(root, directory)).flatMap((name) => {
  const path = join(directory, name);
  return statSync(join(root, path)).isDirectory() ? sourceFiles(path) : path.endsWith('.js') ? [path] : [];
});

function contrast(foreground, background) {
  const luminance = (hex) => {
    const [red, green, blue] = hex.match(/[A-Fa-f0-9]{2}/g).map((channel) => parseInt(channel, 16) / 255)
      .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((first, second) => second - first);
  return (lighter + 0.05) / (darker + 0.05);
}

test('todos los pares de texto y fondo que usa la interfaz cumplen WCAG AA (RNF-024)', () => {
  // [texto, fondo, dónde se usa]. Texto normal: 4,5:1.
  const textPairs = [
    ['text', 'background', 'texto sobre el fondo de pantalla'],
    ['text', 'surface', 'texto en tarjetas'],
    ['muted', 'background', 'texto secundario sobre el fondo'],
    ['muted', 'surface', 'texto secundario en tarjetas'],
    ['muted', 'goldSoft', 'texto secundario en avisos y opción elegida'],
    ['black', 'gold', 'botón principal y filtro activo'],
    ['black', 'goldSoft', 'opción seleccionada, avisos'],
    ['white', 'black', 'tarjeta de objetivo y XP, pestaña activa'],
    ['gold', 'black', 'cifras de objetivo y XP'],
    ['redText', 'surface', 'errores en tarjetas'],
    ['redText', 'background', 'errores sobre el fondo'],
    ['redText', 'redSoft', 'mensaje de respuesta incorrecta'],
    ['red', 'surface', 'acción destructiva en ajustes'],
    ['black', 'redSoft', 'aviso de sesión'],
    ['white', 'red', 'botón de confirmación destructiva'],
    ['success', 'surface', 'meta alcanzada, actividad completada'],
    ['success', 'successSoft', 'mensaje de respuesta correcta, recompensa'],
    ['text', 'successSoft', 'texto de la recompensa'],
    ['black', 'levelA1', 'insignia A1'],
    ['black', 'levelA2', 'insignia A2'],
    ['black', 'levelB1', 'insignia B1'],
    ['black', 'levelB2', 'insignia B2'],
  ];
  textPairs.forEach(([foreground, background, where]) => {
    const ratio = contrast(colors[foreground], colors[background]);
    assert.ok(ratio >= 4.5, `${foreground} sobre ${background} (${where}): ${ratio.toFixed(2)}:1`);
  });
  // Bordes y elementos gráficos que transmiten estado: 3:1 (WCAG 1.4.11).
  [['gold', 'black', 'barra de progreso sobre negro'], ['black', 'background', 'iconos'], ['success', 'successSoft', 'icono de acierto']]
    .forEach(([foreground, background, where]) => assert.ok(contrast(colors[foreground], colors[background]) >= 3, where));
});

test('los colores salen del tema: no hay colores sueltos en pantallas ni componentes', () => {
  const allowed = /(MascotAvatar\.js)$/; // el dibujo del osito define su propia paleta de pelaje
  const offenders = [...sourceFiles('components'), ...sourceFiles('screens')]
    .filter((path) => !allowed.test(path))
    .flatMap((path) => read(path).split('\n')
      .map((line, index) => ({ line, where: `${path}:${index + 1}` }))
      .filter(({ line }) => /(color|Color)\w*:\s*['"](#[0-9a-fA-F]{3,8}|white|black|red|green|blue|gray|grey)['"]/.test(line)))
    .map(({ where }) => where);
  assert.deepEqual(offenders, []);
});

test('ningún control táctil declara menos de 44 puntos (RNF-026–028)', () => {
  const offenders = [...sourceFiles('components'), ...sourceFiles('screens')].flatMap((path) => {
    const source = read(path);
    // Estilos usados por elementos pulsables (Pressable/Touchable/AppButton) con alto o ancho mínimo fijo.
    return [...source.matchAll(/^\s*(\w+):\s*\{([^}]*)\}/gm)]
      .filter(([, name]) => new RegExp(`<(TouchableOpacity|MotionPressable|Pressable|AppButton)[^>]*styles\\.${name}\\b`, 's').test(source))
      .filter(([, , body]) => {
        const sizes = [...body.matchAll(/\b(minHeight|height|minWidth|width):\s*(\d+)/g)]
          .filter(([, property]) => property === 'minHeight' || property === 'height')
          .map(([, , value]) => Number(value));
        return sizes.some((value) => value < 44);
      })
      .map(([, name]) => `${path}: ${name}`);
  });
  assert.deepEqual(offenders, []);
});

test('la política de privacidad cubre cada dato que se guarda del usuario (RNF-042–043, RNF-052)', () => {
  const declared = new Set([...DATA_INVENTORY.flatMap((item) => item.fields), ...DERIVED_FIELDS]);
  // Lo que la app guarda del usuario…
  Object.keys(initialUser).forEach((field) => assert.ok(declared.has(field), `Falta declarar "${field}" (data/user.js)`));
  // …y lo que el servidor escribe en su documento.
  const kotlin = ['UserState.kt', 'Gamification.kt'].map((file) => readFileSync(
    new URL(`../../backend-to-ktor/src/main/kotlin/com/sprache/${file}`, import.meta.url), 'utf8',
  )).join('\n');
  const newUser = kotlin.slice(kotlin.indexOf('internal fun newUser('), kotlin.indexOf('private fun emptyLearningProgress'));
  const topLevel = [...newUser.matchAll(/^ {8}put\("(\w+)"/gm), ...newUser.matchAll(/placementAssessment\?\.let \{ put\("(\w+)"/g)].map(([, field]) => field);
  assert.ok(topLevel.length >= 15, 'No se pudieron leer los campos del usuario en UserState.kt');
  topLevel.forEach((field) => assert.ok(declared.has(field), `Falta declarar "${field}" (UserState.kt)`));
  DATA_INVENTORY.forEach((item) => {
    ['what', 'purpose', 'stored', 'retention'].forEach((key) => assert.ok(item[key]?.length > 10, `${item.id}.${key}`));
  });

  // El documento y la pantalla dicen lo mismo que el inventario.
  const document = readFileSync(new URL('../../PRIVACIDAD.md', import.meta.url), 'utf8');
  assert.ok(document.includes(PRIVACY_UPDATED_AT));
  DATA_INVENTORY.forEach((item) => {
    [item.title, item.what, item.purpose, item.stored, item.retention].forEach((text) => assert.ok(document.includes(text), `PRIVACIDAD.md no recoge: ${text}`));
  });
  PRIVACY_COMMITMENTS.forEach((text) => assert.ok(document.includes(text), `PRIVACIDAD.md no recoge: ${text}`));
  USER_RIGHTS.forEach((right) => assert.ok(document.includes(right.where), `PRIVACIDAD.md no recoge: ${right.where}`));
  const screen = read('screens/PrivacyScreen.js');
  ['DATA_INVENTORY', 'PRIVACY_COMMITMENTS', 'USER_RIGHTS'].forEach((name) => assert.ok(screen.includes(`${name}.map`)));
  // Y se puede leer antes de crear la cuenta y desde el perfil.
  assert.ok(read('screens/RegisterScreen.js').includes("navigate('Privacidad')"));
  assert.ok(read('screens/ProfileScreen.js').includes("navigate('Privacidad')"));
});

test('una versión publicada no puede guardar credenciales en el dispositivo ni hablar sin cifrar (RNF-040–041, RNF-044)', () => {
  assert.equal(resolveApiConfig({ dataMode: 'local' }).error, null);
  assert.match(resolveApiConfig({ dataMode: 'local', production: true }).error, /no está disponible en producción/);
  assert.match(resolveApiConfig({ apiUrl: 'http://api.sprache.app/api', production: true }).error, /HTTPS/);
  assert.match(read('App.js'), /if \(apiConfigurationError\)/);
  // El token de sesión va al almacén seguro del sistema en móvil; AsyncStorage solo en web, donde no existe.
  const auth = read('services/authService.js');
  assert.match(auth, /Platform\.OS === 'web'[\s\S]{0,300}: SecureStore;/);
  assert.match(auth, /const tokenStore = sessionStorage;/);
  assert.equal(/AsyncStorage\.setItem\(TOKEN_KEY/.test(auth), false);
  // Y la caché del dispositivo nunca incluye la contraseña ni su hash.
  assert.equal(/password/i.test(Object.keys(initialUser).join(' ')), false);
});

test('la app no pide permisos del dispositivo que no usa (RNF-054)', () => {
  const config = JSON.parse(read('app.json')).expo;
  assert.deepEqual(config.android.permissions, []);
  ['RECORD_AUDIO', 'CAMERA', 'ACCESS_FINE_LOCATION', 'READ_CONTACTS'].forEach((permission) => {
    assert.ok(config.android.blockedPermissions.includes(`android.permission.${permission}`), permission);
  });
  assert.equal(config.ios.infoPlist, undefined, 'No se declaran textos de permisos de iOS porque no se pide ninguno.');
  const dependencies = Object.keys(JSON.parse(read('package.json')).dependencies);
  ['expo-location', 'expo-camera', 'expo-contacts', 'expo-av', 'expo-audio', 'expo-notifications', 'expo-tracking-transparency']
    .forEach((name) => assert.equal(dependencies.includes(name), false, `${name} añadiría permisos`));
});
