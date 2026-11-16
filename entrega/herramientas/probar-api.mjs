/**
 * Prueba cada endpoint de la API real (incluidos los casos de error) y guarda el resultado en
 * evidencias/consola/pruebas-api.json y pruebas-api.txt. Sirve también como colección de pruebas.
 *
 *   API_URL=http://localhost:8097/api node entrega/herramientas/probar-api.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, '../evidencias/consola');
const API = process.env.API_URL || 'http://localhost:8097/api';
mkdirSync(OUT, { recursive: true });

const EMAIL = `prueba.api.${Date.now()}@example.com`;
const PASSWORD = 'Prueba-API-2026';
let token = '';
const results = [];
const store = {};

const redact = (value) => String(value ?? '')
  .replace(/"token":"[^"]+"/g, '"token":"<JWT redactado>"')
  .replace(/"password":"[^"]*"/g, '"password":"<oculta>"')
  .replace(/"newPassword":"[^"]*"/g, '"newPassword":"<oculta>"')
  .replace(/"resetToken":"[^"]+"/g, '"resetToken":"<código redactado>"')
  .replace(/"passwordHash":"[^"]*"/g, '"passwordHash":"<hash>"');

async function send(method, path, { body, auth = true, headers = {}, raw } = {}) {
  const requestHeaders = { Accept: 'application/json', ...headers };
  if (body !== undefined || raw !== undefined) requestHeaders['Content-Type'] = 'application/json';
  if (auth && token) requestHeaders.Authorization = `Bearer ${token}`;
  const started = performance.now();
  const response = await fetch(`${API}${path}`, {
    method,
    headers: requestHeaders,
    body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* no es JSON */ }
  return { status: response.status, text, json, ms: Math.round(performance.now() - started), requestHeaders };
}

/** Registra una prueba: expected = estado HTTP esperado; check = comprobación extra del cuerpo. */
let testNumber = 0;
const nextId = () => `PT-${String(++testNumber).padStart(2, '0')}`;

async function test(_id, group, title, method, path, options, expected, check = () => true, note = '') {
  const id = nextId();
  let outcome;
  try {
    const response = await send(method, path, options);
    let extra = true;
    try { extra = check(response); } catch { extra = false; }
    outcome = { response, passed: response.status === expected && extra !== false };
  } catch (error) {
    outcome = { response: { status: 0, text: String(error.message), ms: 0 }, passed: false };
  }
  const { response } = outcome;
  const requestBody = options?.raw !== undefined ? options.raw : options?.body !== undefined ? JSON.stringify(options.body) : '';
  results.push({
    id, grupo: group, titulo: title, metodo: method, ruta: `/api${path}`,
    autenticada: Boolean(options?.auth !== false && token),
    peticion: redact(requestBody).slice(0, 360),
    esperado: expected, obtenido: response.status, ms: response.ms,
    aprobada: outcome.passed, nota: note,
    respuesta: redact(response.text).slice(0, 420),
  });
  return response;
}

const complete = (key, body) => ['POST', '/lessons/vocabulary-basics/complete', { body, headers: { 'Idempotency-Key': key } }];

// ----------------------------------------------------------------------------- Salud y catálogo (público)
await test('PT-01', 'Salud', 'Estado del servidor y base de datos en uso', 'GET', '/health', { auth: false }, 200, (r) => r.json.status === 'ok' && ['h2', 'firestore'].includes(r.json.database));
await test('PT-02', 'Catálogo', 'Actividades de nivel A1', 'GET', '/activities?level=A1', { auth: false }, 200, (r) => r.json.length > 20 && r.json.every((a) => a.levelCode === 'A1'));
await test('PT-03', 'Catálogo', 'Filtro combinado nivel + categoría', 'GET', '/activities?level=A2&category=Gramática', { auth: false }, 200, (r) => r.json.length > 0 && r.json.every((a) => a.levelCode === 'A2' && a.category === 'Gramática'));
await test('PT-04', 'Catálogo', 'Lección por identificador', 'GET', '/lessons/vocabulary-basics', { auth: false }, 200, (r) => r.json.questions.length === 3);
await test('PT-05', 'Catálogo', 'Lección de una actividad inexistente', 'GET', '/lessons/by-activity/no-existe', { auth: false }, 404, (r) => r.json.error === 'NOT_FOUND');
await test('PT-06', 'Catálogo', 'Lecturas del nivel A2', 'GET', '/readings?level=A2', { auth: false }, 200, (r) => r.json.length > 0);
await test('PT-07', 'Catálogo', 'Módulos de teoría del nivel B1', 'GET', '/theory?level=B1', { auth: false }, 200, (r) => r.json.length > 0);
await test('PT-08', 'Evaluación', 'Preguntas de la evaluación inicial (sin respuestas)', 'GET', '/placement/questions', { auth: false }, 200, (r) => r.json.length === 3 && !r.text.includes('"answer"'));
await test('PT-09', 'Evaluación', 'Evaluación con 3 aciertos recomienda A2', 'POST', '/placement/evaluate', { auth: false, body: { answers: ['Casa', 'Der', 'Ich gehe morgen zur Uni.'] } }, 200, (r) => r.json.recommendedLevel === 'A2' && r.json.correctAnswers === 3);
await test('PT-10', 'Evaluación', 'Evaluación sin respuestas', 'POST', '/placement/evaluate', { auth: false, body: {} }, 400);

// ----------------------------------------------------------------------------- Registro y sesión
await test('PT-11', 'Cuentas', 'Registro con campos vacíos', 'POST', '/auth/register', { auth: false, body: { name: '', email: '', password: '' } }, 400, (r) => r.json.error === 'BAD_REQUEST');
await test('PT-12', 'Cuentas', 'Registro con correo inválido', 'POST', '/auth/register', { auth: false, body: { name: 'Ana', email: 'sin-arroba', password: PASSWORD } }, 400);
await test('PT-13', 'Cuentas', 'Registro con contraseña corta', 'POST', '/auth/register', { auth: false, body: { name: 'Ana', email: EMAIL, password: 'abc' } }, 400);
await test('PT-14', 'Cuentas', 'Registro con nivel no válido', 'POST', '/auth/register', { auth: false, body: { name: 'Ana', email: EMAIL, password: PASSWORD, initialLevel: 'Z9' } }, 400);
const registered = await test('PT-15', 'Cuentas', 'Registro válido crea la cuenta y devuelve sesión', 'POST', '/auth/register', { auth: false, body: { name: 'Ana Prueba', email: EMAIL, password: PASSWORD, initialLevel: 'A1', dailyGoalMinutes: 15, timezone: 'America/Bogota' } }, 201, (r) => r.json.token && r.json.user.email === EMAIL && !r.text.includes('passwordHash'));
token = registered.json?.token || '';
await test('PT-16', 'Cuentas', 'Registro con correo repetido', 'POST', '/auth/register', { auth: false, body: { name: 'Otra', email: EMAIL, password: PASSWORD } }, 409, (r) => r.json.error === 'EMAIL_EXISTS');
await test('PT-17', 'Cuentas', 'Inicio de sesión correcto', 'POST', '/auth/login', { auth: false, body: { email: EMAIL, password: PASSWORD } }, 200, (r) => Boolean(r.json.token));
await test('PT-18', 'Cuentas', 'Inicio de sesión con contraseña incorrecta', 'POST', '/auth/login', { auth: false, body: { email: EMAIL, password: 'incorrecta-123' } }, 401, (r) => r.json.error === 'UNAUTHORIZED');
await test('PT-19', 'Cuentas', 'Cuerpo JSON mal formado', 'POST', '/auth/login', { auth: false, raw: '{esto no es json' }, 400, (r) => !/Exception|kotlinx/.test(r.text), 'La respuesta no expone detalles internos.');
await test('PT-20', 'Seguridad', 'Ruta privada sin token', 'GET', '/auth/me', { auth: false }, 401);
await test('PT-21', 'Seguridad', 'Ruta privada con token manipulado', 'GET', '/auth/me', { auth: false, headers: { Authorization: `Bearer ${token}x` } }, 401);
await test('PT-22', 'Cuentas', 'Usuario autenticado (restaurar sesión)', 'GET', '/auth/me', {}, 200, (r) => r.json.user.email === EMAIL && r.json.user.timezone === 'America/Bogota');
await test('PT-23', 'Cuentas', 'Renovar el token', 'POST', '/auth/refresh', {}, 200, (r) => Boolean(r.json.token));

// ----------------------------------------------------------------------------- Perfil
await test('PT-24', 'Perfil', 'Actualizar nombre, meta y preferencias', 'PUT', '/auth/profile', { body: { name: 'Ana Actualizada', dailyGoalMinutes: 20, preferences: { sessionMinutes: 10, reviewOrder: 'priority' } } }, 200, (r) => r.json.user.name === 'Ana Actualizada' && r.json.user.dailyGoal === 20 && r.json.user.preferences.sessionMinutes === 10);
await test('PT-25', 'Perfil', 'Meta diaria fuera de rango', 'PUT', '/auth/profile', { body: { dailyGoalMinutes: 999 } }, 400);
await test('PT-26', 'Perfil', 'Zona horaria inexistente', 'PUT', '/auth/profile', { body: { timezone: 'Marte/Olympus' } }, 400);
await test('PT-27', 'Perfil', 'Preferencia con valor no válido', 'PUT', '/auth/profile', { body: { preferences: { sessionMinutes: 0 } } }, 400);

// ----------------------------------------------------------------------------- Lecciones
await test('PT-28', 'Lecciones', 'Guardar la lección en curso (borrador)', 'PUT', '/lessons/draft', { body: { activityId: 'vocabulary', completionId: 'prueba-1', questionIndex: 1 } }, 200, (r) => r.json.activeLessonProgress.status === 'in_progress' && Boolean(r.json.activeLessonProgress.startedAt));
const body = { activityId: 'vocabulary', durationSeconds: 90, answers: ['Haus', 'Libro', 'Morgen'], hintsUsed: [false, false, true] };
const first = await test('PT-29', 'Lecciones', 'Completar lección: el servidor corrige y calcula el XP', ...complete('clave-prueba-1', body), 200, (r) => r.json.session.correctAnswers === 3 && r.json.xpGained === 50 && r.json.session.durationSource === 'clamped' && r.json.unlockedAchievements.length > 0, 'Se declararon 90 s, pero la lección se abrió hace menos de 1 s: el servidor recorta la duración al tiempo real (≈10 s), por eso el XP es 50 y no 51.');
const replay = await test('PT-30', 'Lecciones', 'Reintento con la misma clave de idempotencia', ...complete('clave-prueba-1', body), 200, (r) => r.text === first.text, 'La respuesta es idéntica y no se duplica la sesión.');
await test('PT-31', 'Lecciones', 'Misma clave con otro contenido', ...complete('clave-prueba-1', { ...body, durationSeconds: 5 }), 409, (r) => r.json.error === 'IDEMPOTENCY_KEY_REUSED');
await test('PT-32', 'Lecciones', 'Completar sin cabecera Idempotency-Key', 'POST', '/lessons/vocabulary-basics/complete', { body }, 400);
await test('PT-33', 'Lecciones', 'Número de respuestas incorrecto', ...complete('clave-prueba-2', { durationSeconds: 5, answers: ['Haus'] }), 400);
await test('PT-34', 'Lecciones', 'Lección inexistente', 'POST', '/lessons/no-existe/complete', { body, headers: { 'Idempotency-Key': 'clave-prueba-3' } }, 404);
const me = (await send('GET', '/auth/me')).json.user;
results.push({ id: nextId(), grupo: 'Lecciones', titulo: 'No se duplicó la sesión tras el reintento', metodo: 'GET', ruta: '/api/auth/me', autenticada: true, peticion: '', esperado: 1, obtenido: me.sessions.length, ms: 0, aprobada: me.sessions.length === 1 && replay.status === 200, nota: 'Sesiones registradas tras 2 envíos con la misma clave.', respuesta: `sessions.length = ${me.sessions.length}; xp = ${me.xp}` });

// ----------------------------------------------------------------------------- Progreso y repasos
await test('PT-36', 'Progreso', 'Resumen de progreso', 'GET', '/progress', {}, 200, (r) => r.json.xp === 50 && r.json.weeklyActivity.length === 7 && r.json.streak === 1);
await test('PT-37', 'Progreso', 'Logros y retos semanales', 'GET', '/achievements', {}, 200, (r) => r.json.achievements.length === 6 && r.json.weeklyChallenges.length >= 4);
await test('PT-38', 'Repasos', 'Registrar una palabra fallada', 'POST', '/progress/failed-word', { body: { question: { id: 'q1', vocabulary: { term: 'Hallo', translation: 'hola' } }, correct: false } }, 200, (r) => r.json.failedWords.hallo.mistakes === 1);
await test('PT-39', 'Repasos', 'Lección de repaso de palabras falladas', 'GET', '/lessons/failed-words-review', {}, 200, (r) => r.json.questions.length === 1);
await test('PT-40', 'Repasos', 'Registrar avance de lectura', 'POST', '/progress/learning-module', { body: { type: 'readings', moduleId: 'reading-city', payload: { completed: true } } }, 200, (r) => r.json.learningProgress.readings['reading-city'].completed === true);
await test('PT-41', 'Repasos', 'Tipo de módulo no válido', 'POST', '/progress/learning-module', { body: { type: 'otro', moduleId: 'x', payload: {} } }, 400);

// ----------------------------------------------------------------------------- Mascota
await test('PT-42', 'Mascota', 'Estado de la mascota y catálogo', 'GET', '/mascot', {}, 200, (r) => r.json.availableAccessories.length === 9 && r.json.unlockedAccessoryIds.includes('scarf'));
await test('PT-43', 'Mascota', 'Accesorio aún bloqueado', 'PUT', '/mascot/accessories', { body: { slot: 'head', accessoryId: 'crown' } }, 403, (r) => r.json.error === 'ACCESSORY_LOCKED');
await test('PT-44', 'Mascota', 'Equipar un accesorio desbloqueado', 'PUT', '/mascot/accessories', { body: { slot: 'neck', accessoryId: 'scarf' } }, 200, (r) => r.json.mascot.selectedAccessories.neck === 'scarf');
await test('PT-45', 'Mascota', 'Accesorio en una categoría equivocada', 'PUT', '/mascot/accessories', { body: { slot: 'head', accessoryId: 'scarf' } }, 400);

// ----------------------------------------------------------------------------- Tutor
await test('PT-46', 'Tutor', 'Conversación con el tutor (reglas del servidor)', 'POST', '/ai/chat', { body: { message: 'Explícame el acusativo', level: 'A1' } }, 200, (r) => r.json.reply.length > 20);
await test('PT-47', 'Tutor', 'Generar un ejercicio', 'POST', '/ai/generate-exercise', { body: { level: 'A2' } }, 200, (r) => Boolean(r.json.exercise.type));

// ----------------------------------------------------------------------------- Recuperación de contraseña
const forgotUnknown = await send('POST', '/auth/forgot-password', { auth: false, body: { email: `nadie.${Date.now()}@example.com` } });
const forgotKnown = await test('PT-48', 'Recuperación', 'Pedir código con una cuenta existente', 'POST', '/auth/forgot-password', { auth: false, body: { email: EMAIL } }, 200, (r) => Object.keys(r.json).sort().join() === Object.keys(forgotUnknown.json).sort().join(), 'La respuesta tiene la misma forma que con un correo inexistente: no revela qué cuentas existen.');
await test('PT-49', 'Recuperación', 'Restablecer con un código incorrecto', 'POST', '/auth/reset-password', { auth: false, body: { email: EMAIL, token: 'AAAAAAAA', newPassword: 'Nueva-Clave-2026' } }, 400, (r) => r.json.error === 'INVALID_TOKEN');
await test('PT-50', 'Recuperación', 'Restablecer con el código correcto', 'POST', '/auth/reset-password', { auth: false, body: { email: EMAIL, token: forgotKnown.json.resetToken, newPassword: 'Nueva-Clave-2026' } }, 200);
await test('PT-51', 'Recuperación', 'La contraseña anterior ya no sirve', 'POST', '/auth/login', { auth: false, body: { email: EMAIL, password: PASSWORD } }, 401);

await test('', 'Lecciones', 'Lección de una actividad del catálogo', 'GET', '/lessons/by-activity/vocabulary', { auth: false }, 200, (r) => r.json.questions.length > 0);
await test('', 'Repasos', 'Lección de repaso espaciado', 'GET', '/lessons/spaced-review', {}, 200, (r) => Array.isArray(r.json.questions));
await test('', 'Mascota', 'Descartar el aviso de recompensa', 'POST', '/mascot/dismiss-reward', {}, 200, (r) => r.json.mascot.newlyUnlockedAccessoryIds.length === 0);
await test('', 'Lecciones', 'Descartar la lección en curso', 'DELETE', '/lessons/draft', {}, 200, (r) => r.json.activeLessonProgress === null);

// ----------------------------------------------------------------------------- Datos de la cuenta
await test('PT-52', 'Cuenta', 'Exportar los datos de la cuenta', 'GET', '/auth/export', {}, 200, (r) => r.json.format === 'sprache-export-v1' && !/passwordHash|\$2a\$/.test(r.text));
await test('PT-53', 'Cuenta', 'Reiniciar el progreso', 'POST', '/progress/reset', {}, 200, (r) => r.json.user.sessions.length === 0 && r.json.user.xp === 0 && r.json.user.mascot.unlockedAccessoryIds.includes('scarf'), 'Se conservan los accesorios de la mascota.');
await test('PT-54', 'Cuenta', 'Eliminar la cuenta con contraseña incorrecta', 'DELETE', '/auth/account', { body: { password: 'incorrecta-123' } }, 403, (r) => r.json.error === 'INVALID_PASSWORD');
await test('PT-55', 'Cuenta', 'Eliminar la cuenta', 'DELETE', '/auth/account', { body: { password: 'Nueva-Clave-2026' } }, 200, (r) => r.json.deleted === true);
await test('PT-56', 'Cuenta', 'El token ya no da acceso a una cuenta eliminada', 'GET', '/auth/me', {}, 401);
await test('PT-57', 'Cuenta', 'Iniciar sesión en la cuenta eliminada', 'POST', '/auth/login', { auth: false, body: { email: EMAIL, password: 'Nueva-Clave-2026' } }, 401);
await test('PT-58', 'Seguridad', 'Ruta inexistente', 'GET', '/no-existe', { auth: false }, 404, (r) => r.json.error === 'NOT_FOUND');

const passed = results.filter((r) => r.aprobada).length;
writeFileSync(join(OUT, 'pruebas-api.json'), JSON.stringify({ api: API, fecha: new Date().toISOString(), total: results.length, aprobadas: passed, resultados: results }, null, 2));
const lines = results.map((r) => `${r.aprobada ? '✔' : '✘'} ${r.id}  ${r.metodo.padEnd(6)} ${r.ruta.padEnd(36)} esperado ${r.esperado} · obtenido ${r.obtenido} · ${r.ms} ms — ${r.titulo}`);
writeFileSync(join(OUT, 'pruebas-api.txt'), `${lines.join('\n')}\n\nTotal: ${results.length} · aprobadas: ${passed} · fallidas: ${results.length - passed}\n`);
console.log(lines.join('\n'));
console.log(`\nTotal ${results.length}, aprobadas ${passed}`);
process.exit(passed === results.length ? 0 : 1);
