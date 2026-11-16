/**
 * Recorre la aplicación real (React Native Expo exportada a web) contra el backend Ktor real y guarda:
 *  - capturas de pantalla (evidencias/capturas/*.png)
 *  - el tráfico HTTP entre app y API, sin secretos (evidencias/consola/trafico-api.json)
 *  - el estado de la base de datos H2 en cada fase (evidencias/consola/bd-*.txt)
 *
 * Uso (con la API en :8097 y la app exportada en :8093, ver entrega/README.md):
 *   node entrega/herramientas/capturar-evidencias.mjs
 */
import { chromium } from '../../Sprache/node_modules/@playwright/test/index.mjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, '../evidencias');
const WEB = process.env.WEB_URL || 'http://localhost:8093/';
const API = process.env.API_URL || 'http://localhost:8097/api';
const DB_URL = process.env.EVIDENCE_DB_URL; // jdbc:h2:file:...;AUTO_SERVER=TRUE (misma base que usa la API)
const EMAIL = 'estudiante.demo@example.com';
const PASSWORD = 'Demo-2026-ok'; // cuenta ficticia que solo existe en la base de evidencias
const NAME = 'Estudiante Demo';
mkdirSync(join(OUT, 'capturas'), { recursive: true });
mkdirSync(join(OUT, 'consola'), { recursive: true });

const failures = [];
const traffic = [];
let counter = 0;

function redact(text) {
  return String(text ?? '')
    .replace(/"token":"[^"]+"/g, '"token":"<JWT redactado>"')
    .replace(/"password":"[^"]*"/g, '"password":"<oculta>"')
    .replace(/"newPassword":"[^"]*"/g, '"newPassword":"<oculta>"')
    .replace(/"resetToken":"[^"]+"/g, '"resetToken":"<código redactado>"')
    .replace(/"token":"[^"]*"/g, '"token":"<redactado>"')
    .replace(/"passwordHash":"[^"]*"/g, '"passwordHash":"<hash>"');
}

function h2(label, sql) {
  if (!DB_URL) return;
  const jar = execFileSync('bash', ['-lc', `ls ${homedir()}/.gradle/caches/modules-2/files-2.1/com.h2database/h2/*/*/h2-*.jar | grep -v sources | head -1`]).toString().trim();
  const out = execFileSync('java', ['-cp', jar, 'org.h2.tools.Shell', '-url', DB_URL, '-user', 'sa', '-password', '', '-sql', sql]).toString();
  writeFileSync(join(OUT, 'consola', `bd-${label}.txt`), `> ${sql.replace(/\s+/g, ' ')}\n\n${out}`);
}

const SQL_USERS = `SELECT email, version, LEFT(password_hash, 7) || '…' AS bcrypt, LENGTH(user_json) AS bytes,
  REGEXP_SUBSTR(user_json, '"name":"[^"]*"') AS nombre, REGEXP_SUBSTR(user_json, '"totalSessions":[0-9]+') AS sesiones,
  REGEXP_SUBSTR(user_json, '"xp":[0-9]+') AS xp, REGEXP_SUBSTR(user_json, '"streak":[0-9]+') AS racha FROM users`;
const SQL_COMPLETIONS = `SELECT LEFT(idempotency_key, 18) AS clave, user_email, lesson_id, completed_at FROM lesson_completions ORDER BY completed_at`;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true, locale: 'es-CO', timezoneId: 'America/Bogota' });
const page = await context.newPage();

page.on('response', async (response) => {
  const url = response.url();
  if (!url.startsWith(API)) return;
  const request = response.request();
  if (request.method() === 'OPTIONS') return;
  let body = '';
  try { body = await response.text(); } catch { /* sin cuerpo */ }
  traffic.push({
    n: traffic.length + 1,
    metodo: request.method(),
    ruta: url.slice(API.length),
    estado: response.status(),
    cuerpoPeticion: redact(request.postData()).slice(0, 500),
    cuerpoRespuesta: redact(body).slice(0, 700),
  });
});

async function shot(name, { tall = 0, locator } = {}) {
  counter += 1;
  const file = join(OUT, 'capturas', `${String(counter).padStart(2, '0')}-${name}.png`);
  await page.waitForTimeout(450);
  if (tall) {
    await page.setViewportSize({ width: 390, height: tall });
    await page.waitForTimeout(450);
    await page.screenshot({ path: file });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
  } else if (locator) {
    await locator.screenshot({ path: file });
  } else {
    await page.screenshot({ path: file });
  }
  return file;
}

async function step(name, fn) {
  try {
    await fn();
  } catch (error) {
    failures.push(`${name}: ${String(error.message).split('\n')[0]}`);
    try { await page.screenshot({ path: join(OUT, 'capturas', `fallo-${name}.png`) }); } catch { /* ignore */ }
  }
}

const tab = (name) => page.getByRole('tab', { name });
/** Despliega «Más formas de aprender» solo si el botón buscado todavía no se ve. */
async function openMoreWays(buttonName = 'Lecturas') {
  const target = page.getByRole('button', { name: buttonName, exact: typeof buttonName === 'string' });
  if (!(await target.isVisible())) await page.getByRole('button', { name: /formas de aprender/ }).click();
}
const check = async () => { await page.getByRole('button', { name: 'Comprobar' }).click(); };
const next = async () => { await page.getByRole('button', { name: /Siguiente|Ver resumen/ }).click(); };

// ---------------------------------------------------------------------------- 1. Inicio y registro
await step('inicio', async () => {
  await page.goto(WEB);
  await page.getByRole('button', { name: 'Crear cuenta' }).waitFor();
  await shot('inicio-bienvenida');
});

await step('registro', async () => {
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByLabel('Nombre').fill(NAME);
  await page.getByLabel('Correo electrónico').fill('correo-sin-arroba');
  await page.getByRole('textbox', { name: 'Contraseña' }).fill('abc');
  await page.getByRole('button', { name: 'Continuar' }).click({ trial: false }).catch(() => {});
  await shot('registro-validacion-datos-invalidos');
  await page.getByLabel('Correo electrónico').fill(EMAIL);
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(PASSWORD);
  await shot('registro-datos-validos');
  await page.getByRole('button', { name: 'Continuar' }).click();
  for (const answer of ['Casa', 'Der', 'Ich gehe morgen zur Uni.']) await page.getByLabel(answer, { exact: true }).click();
  await shot('registro-evaluacion-inicial');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await shot('registro-motivacion');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await shot('registro-meta-diaria');
  await page.getByRole('button', { name: 'Crear perfil' }).click();
  await page.getByText(/Hola, /).waitFor();
});

// ---------------------------------------------------------------------------- 2. Inicio y actividades
await step('home', async () => {
  await shot('inicio-principal');
  await page.getByRole('radio', { name: '10 minutos', exact: true }).click();
  await page.waitForTimeout(700);
  await shot('inicio-tiempo-por-sesion');
});

await step('actividades', async () => {
  await tab('Explorar actividades').click();
  await page.getByRole('radio', { name: 'Filtrar por nivel: A1 · Inicial' }).click();
  await shot('actividades-catalogo');
  await page.getByRole('radio', { name: 'Filtrar por categoría: Gramática' }).click();
  await shot('actividades-filtro-gramatica');
  await page.getByRole('radio', { name: 'Filtrar por categoría: Todas' }).click();
});

// ---------------------------------------------------------------------------- 3. Lecciones (6 formatos)
const lessons = [
  ['multiple-choice', 'vocabulary-basics'],
  ['dictation', 'dictation-basics'],
  ['fill-blanks', 'fill-blanks-basics'],
  ['word-order', 'word-order-basics'],
  ['write-response', 'write-response-basics'],
  ['listening', 'listening-basics'],
];
const answerByType = {
  'multiple-choice': async (q) => page.getByRole('radio', { name: q.answer, exact: true }).click(),
  dictation: async (q) => page.getByLabel('Campo de texto para dictado').fill(q.answer.toLowerCase()),
  'fill-blanks': async (q) => page.getByLabel(/Espacio en blanco/).fill(q.answer),
  'write-response': async (q) => page.getByLabel('Campo de texto para respuesta escrita').fill(q.answer),
  'word-order': async (q) => { for (const word of q.answer.split(/\s+/)) await page.getByRole('button', { name: word, exact: true }).first().click(); },
  listening: async (q) => { for (const sub of q.questions) await page.getByLabel(sub.correctAnswer, { exact: true }).first().click(); },
};

for (const [type, lessonId] of lessons) {
  await step(`leccion-${type}`, async () => {
    const lesson = await (await fetch(`${API}/lessons/${lessonId}`)).json();
    await tab('Explorar actividades').click();
    await page.getByRole('radio', { name: 'Filtrar por nivel: Todos los niveles' }).click();
    const card = page.getByRole('button', { name: new RegExp(`^${lesson.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.`) }).first();
    const more = page.getByRole('button', { name: /^Mostrar las \d+ lecciones/ });
    for (let i = 0; i < 12 && !(await card.isVisible()) && (await more.count()) > 0; i += 1) await more.first().click();
    await card.click();
    await page.getByText(`Pregunta 1 de ${lesson.questions.length}`).first().waitFor();
    await shot(`leccion-${type}`);
    for (const [index, question] of lesson.questions.entries()) {
      if (type === 'multiple-choice' && index === 0) {
        const wrong = question.options.find((option) => option !== question.answer);
        await page.getByRole('radio', { name: wrong, exact: true }).click();
        await check();
        await shot('leccion-respuesta-incorrecta');
        await page.getByRole('radio', { name: question.answer, exact: true }).click();
        await check();
        await shot('leccion-respuesta-correcta');
        await next();
        continue;
      }
      await answerByType[type](question);
      await check();
      if (index === 0 && type === 'dictation') await shot('leccion-dictado-correcto');
      await next();
    }
    await page.getByText('100%').waitFor();
    if (type === 'multiple-choice') await shot('leccion-resumen-sesion');
    await page.getByRole('button', { name: 'Volver', exact: true }).click();
    await page.waitForTimeout(500);
  });
}

await step('bd-despues-de-lecciones', async () => {
  h2('usuarios-tras-lecciones', SQL_USERS);
  h2('completados-tras-lecciones', SQL_COMPLETIONS);
});

// ---------------------------------------------------------------------------- 4. Progreso, perfil, mascota
await step('progreso', async () => {
  await tab(/Progreso/).click();
  await page.getByText('Tu Progreso').waitFor();
  await shot('progreso', { tall: 2100 });
});

await step('perfil', async () => {
  await tab(/Perfil/).click();
  await page.getByText('Tu Perfil').waitFor();
  await shot('perfil', { tall: 2400 });
  await page.getByRole('tab', { name: /Cuello/ }).click();
  await page.getByRole('radio', { name: /Pañuelo/ }).click();
  await page.waitForTimeout(700);
  await shot('perfil-mascota-con-accesorio', { tall: 2400 });
});

await step('editar-nombre', async () => {
  await page.getByRole('button', { name: 'Editar nombre' }).click();
  await shot('perfil-editar-nombre');
  await page.getByLabel('Nombre del perfil').fill(`${NAME} (editado)`);
  await page.getByRole('button', { name: 'Guardar' }).click();
  await page.waitForTimeout(900);
  await shot('perfil-nombre-actualizado');
  h2('usuarios-tras-actualizar', SQL_USERS);
});

await step('exportar', async () => {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar mis datos' }).click()]);
  const fs = await import('node:fs/promises');
  const text = await fs.readFile(await download.path(), 'utf8');
  writeFileSync(join(OUT, 'consola', 'exportacion-datos.json'), redact(text).slice(0, 4000));
});

await step('privacidad', async () => {
  await page.getByRole('button', { name: 'Privacidad y datos' }).click();
  await page.getByText('Lo que no hacemos').waitFor();
  await shot('privacidad', { tall: 2600 });
  await page.getByRole('button', { name: 'Volver', exact: true }).click();
});

// ---------------------------------------------------------------------------- 5. Más formas de aprender
await step('lecturas', async () => {
  await tab(/Inicio/).click();
  await openMoreWays('Lecturas');
  await shot('inicio-mas-formas-de-aprender');
  await page.getByRole('button', { name: 'Lecturas', exact: true }).click();
  await page.getByText('Lecturas en alemán').waitFor();
  await shot('lecturas', { tall: 1500 });
  await page.getByRole('button', { name: 'Volver a la pantalla anterior' }).click();
});

await step('teoria', async () => {
  await openMoreWays('Teoría del alemán');
  await page.getByRole('button', { name: 'Teoría del alemán' }).click();
  await page.waitForTimeout(900);
  await shot('teoria', { tall: 1500 });
  await page.getByRole('button', { name: 'Volver a la pantalla anterior' }).click();
});

await step('pronunciacion', async () => {
  await openMoreWays('Pronunciación');
  await page.getByRole('button', { name: 'Pronunciación', exact: true }).click();
  await page.waitForTimeout(900);
  await shot('pronunciacion', { tall: 1500 });
  await page.getByRole('button', { name: 'Volver a la pantalla anterior' }).click();
});

await step('tutor', async () => {
  await openMoreWays(/Tutor IA/);
  await page.getByRole('button', { name: /Tutor IA/ }).click();
  await page.getByPlaceholder('Escribe en alemán o español...').fill('Explícame el acusativo');
  await page.getByPlaceholder('Escribe en alemán o español...').press('Enter');
  await page.waitForTimeout(1500);
  await shot('tutor-conversacion', { tall: 1200 });
  await page.getByRole('button', { name: 'Volver', exact: true }).first().click();
});

// ---------------------------------------------------------------------------- 6. Errores y acciones destructivas
await step('reinicio', async () => {
  await tab(/Perfil/).click();
  await page.getByRole('button', { name: 'Reiniciar progreso' }).click();
  await shot('perfil-confirmar-reinicio');
  await page.getByRole('button', { name: 'Cancelar' }).click();
});

await step('eliminar-cuenta-error', async () => {
  await page.getByRole('button', { name: 'Eliminar cuenta' }).click();
  await page.getByLabel('Contraseña para confirmar').fill('contraseña-incorrecta');
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await page.getByText('La contraseña no coincide. No se eliminó la cuenta.').waitFor();
  await shot('perfil-eliminar-cuenta-contrasena-incorrecta');
  await page.getByRole('button', { name: 'Cancelar' }).click();
});

await step('cerrar-sesion-y-login', async () => {
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await shot('login');
  await page.getByLabel('Correo electrónico', { exact: true }).fill(EMAIL);
  await page.getByRole('textbox', { name: 'Contraseña', exact: true }).fill('clave-equivocada');
  await page.getByRole('button', { name: /Iniciar sesión|Entrar/ }).last().click();
  await page.getByText('Correo o contraseña incorrectos.').waitFor();
  await shot('login-credenciales-incorrectas');
});

await step('recuperacion', async () => {
  await page.getByLabel('¿Olvidaste tu contraseña?').click();
  await page.getByLabel('Correo electrónico para recuperar contraseña').fill(EMAIL);
  await page.getByRole('button', { name: 'Generar código' }).click();
  await page.getByLabel('Código de recuperación').waitFor();
  await shot('login-recuperar-contrasena');
  await page.getByLabel('Nueva contraseña').fill('Demo-2026-nueva');
  await page.getByRole('button', { name: 'Restablecer contraseña' }).click();
  await page.waitForTimeout(2200);
});

await step('login-correcto', async () => {
  await page.getByLabel('Correo electrónico', { exact: true }).fill(EMAIL);
  await page.getByRole('textbox', { name: 'Contraseña', exact: true }).fill('Demo-2026-nueva');
  await page.getByRole('button', { name: /Iniciar sesión|Entrar/ }).last().click();
  await page.getByText(/Hola, /).waitFor();
  await shot('login-correcto-datos-del-servidor');
});

await step('sin-conexion', async () => {
  await page.route('**/api/auth/refresh', (route) => route.abort('internetdisconnected'));
  await page.reload();
  await page.getByText(/Sin conexión\. Ves tus datos guardados/).waitFor({ timeout: 25000 });
  await shot('error-sin-conexion');
  await page.unroute('**/api/auth/refresh');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await page.waitForTimeout(1200);
});

await step('eliminar-cuenta', async () => {
  h2('usuarios-antes-de-eliminar', SQL_USERS);
  await tab(/Perfil/).click();
  await page.getByRole('button', { name: 'Eliminar cuenta' }).click();
  await page.getByLabel('Contraseña para confirmar').fill('Demo-2026-nueva');
  await shot('perfil-eliminar-cuenta-confirmacion');
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await page.getByRole('button', { name: 'Crear cuenta' }).waitFor();
  await shot('cuenta-eliminada-vuelta-al-inicio');
  h2('usuarios-tras-eliminar', `${SQL_USERS}; SELECT COUNT(*) AS cuentas FROM users; SELECT COUNT(*) AS claves_idempotencia FROM lesson_completions`);
});

writeFileSync(join(OUT, 'consola', 'trafico-api.json'), JSON.stringify(traffic, null, 2));
writeFileSync(join(OUT, 'consola', 'resumen-captura.txt'), `Capturas: ${readdirSync(join(OUT, 'capturas')).length}\nPeticiones HTTP registradas: ${traffic.length}\nPasos fallidos: ${failures.length}\n${failures.join('\n')}\n`);
await browser.close();
console.log(`Capturas: ${counter}, peticiones: ${traffic.length}, fallos: ${failures.length}`);
failures.forEach((failure) => console.log(' ✘', failure));
