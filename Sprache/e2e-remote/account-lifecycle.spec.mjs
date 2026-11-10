import { expect, test } from '@playwright/test';

const API = 'http://localhost:8098/api';
const password = 'lernen123';

test('cuenta en el servidor: registro, lección, ajustes, otra sesión y borrado', async ({ page, request }) => {
  const email = `e2e-${Date.now()}@example.com`;
  page.on('console', (message) => { if (message.type() === 'error') console.log('[app]', message.text().slice(0, 400)); });
  page.on('response', async (response) => { if (response.url().includes('/api/') && response.status() >= 400) console.log('[api]', response.status(), response.url(), (await response.text()).slice(0, 300)); });
  await page.goto('/');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByLabel('Nombre').fill('Remota');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
  await page.getByRole('button', { name: 'Continuar' }).click();

  // La evaluación la corrige el servidor: 3 aciertos → A2.
  await page.getByLabel('Casa', { exact: true }).click();
  await page.getByLabel('Der', { exact: true }).click();
  await page.getByLabel('Ich gehe morgen zur Uni.', { exact: true }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Crear perfil' }).click();
  await expect(page.getByText(/Hola, Remota/)).toBeVisible();

  // El catálogo llega de la API y se abre en el nivel recomendado por el servidor.
  await page.getByRole('tab', { name: 'Explorar actividades' }).click();
  await expect(page.getByRole('radio', { name: 'Filtrar por nivel: A2 · Elemental' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: /Nivel: A2/ }).first()).toBeVisible();

  // Completar una lección: el servidor corrige, guarda la sesión y devuelve XP y logros.
  await page.getByRole('radio', { name: 'Filtrar por nivel: A1 · Inicial' }).click();
  await page.getByRole('button', { name: /Vocabulario básico/ }).first().click();
  for (const answer of ['Haus', 'Libro', 'Morgen']) {
    await page.getByRole('radio', { name: new RegExp(`^${answer}`) }).click();
    await page.getByRole('button', { name: 'Comprobar' }).click();
    await page.getByRole('button', { name: /Siguiente|Ver resumen/ }).click();
  }
  await expect(page.getByText('100%')).toBeVisible();
  await expect(page.getByText(/Nueva insignia: Primer paso/)).toBeVisible();
  await page.getByRole('button', { name: 'Volver' }).click();

  // Lo que muestra la app es lo que guardó la base de datos.
  const login = await request.post(`${API}/auth/login`, { data: { email, password } });
  expect(login.ok()).toBeTruthy();
  const { token, user } = await login.json();
  expect(user.placementAssessment.recommendedLevel).toBe('A2');
  expect(user.sessions).toHaveLength(1);
  expect(user.sessions[0].correctAnswers).toBe(3);
  expect(user.streak).toBe(1);
  expect(user.mascot.unlockedAccessoryIds).toEqual(['scarf']);
  await page.getByRole('tab', { name: /Progreso/ }).click();
  await expect(page.getByText(`${user.xp} XP`, { exact: true })).toBeVisible();

  // Ajustes: se guardan en el servidor y "Restablecer ajustes" los devuelve a su valor inicial.
  await page.getByRole('tab', { name: /Perfil/ }).click();
  await page.getByRole('radio', { name: '10 minutos', exact: true }).click();
  await expect(page.getByRole('radio', { name: '10 minutos', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(async () => {
    const me = await request.get(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
    return (await me.json()).user.preferences.sessionMinutes;
  }).toBe(10);
  await page.getByRole('button', { name: 'Restablecer ajustes' }).click();
  await page.getByRole('button', { name: 'Restablecer ajustes' }).last().click();
  await expect(page.getByRole('radio', { name: 'Sin límite de tiempo' })).toHaveAttribute('aria-checked', 'true');

  // La sesión sobrevive a recargar y los datos vuelven tras cerrar sesión e iniciar de nuevo.
  await page.reload();
  await expect(page.getByText(/Hola, Remota/)).toBeVisible();
  await page.getByRole('tab', { name: /Perfil/ }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByRole('textbox', { name: 'Contraseña' }).fill('incorrecta1');
  await page.getByRole('button', { name: /Iniciar sesión|Entrar/ }).last().click();
  await expect(page.getByText('Correo o contraseña incorrectos.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
  await page.getByRole('button', { name: /Iniciar sesión|Entrar/ }).last().click();
  await expect(page.getByText(/Hola, Remota/)).toBeVisible();
  await expect(page.getByText('1 día aprendido')).toBeVisible();

  // Eliminar cuenta: pide contraseña, rechaza la incorrecta y borra todo en el servidor.
  await page.getByRole('tab', { name: /Perfil/ }).click();
  await page.getByRole('button', { name: 'Eliminar cuenta' }).click();
  await page.getByLabel('Contraseña para confirmar').fill('incorrecta1');
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await expect(page.getByText('La contraseña no coincide. No se eliminó la cuenta.')).toBeVisible();
  await page.getByLabel('Contraseña para confirmar').fill(password);
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await expect(page.getByText('Aprende alemán en minutos cada día.')).toBeVisible();
  expect((await request.post(`${API}/auth/login`, { data: { email, password } })).status()).toBe(401);
  expect((await request.get(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } })).status()).toBe(401);
});

test('sin conexión con el servidor la app avisa y permite reintentar', async ({ page }) => {
  await page.route('**/api/auth/login', (route) => route.abort('connectionrefused'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.getByLabel('Correo electrónico').fill('nadie@example.com');
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
  await page.getByRole('button', { name: /Iniciar sesión|Entrar/ }).last().click();
  await expect(page.getByText(/No pudimos conectar con el servidor/)).toBeVisible();
});

async function registerThroughApi(request, name = 'Formatos') {
  const email = `e2e-${Date.now()}-${Math.round(Math.random() * 1e6)}@example.com`;
  const response = await request.post(`${API}/auth/register`, { data: { name, email, password } });
  expect(response.ok()).toBeTruthy();
  return { email, ...(await response.json()) };
}

async function signIn(page, email) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
  await page.getByRole('button', { name: /Iniciar sesión|Entrar/ }).last().click();
  await expect(page.getByText(/^Hola, /)).toBeVisible();
}

async function checkAndContinue(page) {
  await page.getByRole('button', { name: 'Comprobar' }).click();
  await page.getByRole('button', { name: /Siguiente|Ver resumen/ }).click();
}

// Cómo se responde en pantalla cada formato, usando la clave de la lección servida por la API.
const answerByType = {
  'multiple-choice': async (page, question) => {
    await page.getByRole('radio', { name: question.answer, exact: true }).click();
  },
  dictation: async (page, question) => {
    // Se escribe en minúsculas y sin diéresis: la normalización debe aceptarlo igual que el servidor.
    await page.getByLabel('Campo de texto para dictado').fill(question.answer.toLowerCase().replace(/ß/g, 'ss'));
  },
  'fill-blanks': async (page, question) => {
    await page.getByLabel(/Espacio en blanco/).fill(`  ${question.answer.toUpperCase()} `);
  },
  'write-response': async (page, question) => {
    await page.getByLabel('Campo de texto para respuesta escrita').fill(`${question.answer}.`);
  },
  'word-order': async (page, question) => {
    for (const word of question.answer.split(/\s+/)) {
      await page.getByRole('button', { name: word, exact: true }).first().click();
    }
  },
  listening: async (page, question) => {
    for (const sub of question.questions) {
      await page.getByLabel(sub.correctAnswer, { exact: true }).first().click();
    }
  },
};

test('los seis formatos de ejercicio se completan en pantalla y el servidor los da por correctos', async ({ page, request }) => {
  const { email, token } = await registerThroughApi(request);
  await signIn(page, email);
  const lessons = {
    'multiple-choice': 'vocabulary-basics',
    dictation: 'dictation-basics',
    'fill-blanks': 'fill-blanks-basics',
    'word-order': 'word-order-basics',
    'write-response': 'write-response-basics',
    listening: 'listening-basics',
  };
  let expectedSessions = 0;
  for (const [type, lessonId] of Object.entries(lessons)) {
    const lesson = await (await request.get(`${API}/lessons/${lessonId}`)).json();
    await page.getByRole('tab', { name: 'Explorar actividades' }).click();
    await page.getByRole('radio', { name: 'Filtrar por nivel: Todos los niveles' }).click();
    const card = page.getByRole('button', { name: new RegExp(`^${lesson.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.`) }).first();
    if (!(await card.isVisible())) {
      // Al desplegar una sección su botón cambia de nombre, así que se pulsa siempre el primero que quede.
      const more = page.getByRole('button', { name: /^Mostrar las \d+ lecciones/ });
      while (await more.count() > 0) await more.first().click();
    }
    await card.click();
    await expect(page.getByText(`Pregunta 1 de ${lesson.questions.length}`).first()).toBeVisible();
    for (const question of lesson.questions) {
      expect(question.type || 'multiple-choice', `${lessonId} mezcla formatos`).toBe(type);
      if (type === 'dictation' || type === 'word-order') {
        await expect(page.getByRole('heading', { name: question.answer, exact: true }), 'la respuesta no debe verse').toHaveCount(0);
      }
      await answerByType[type](page, question);
      await checkAndContinue(page);
    }
    await expect(page.getByText('100%'), `formato ${type}`).toBeVisible();
    await page.getByRole('button', { name: 'Volver' }).click();
    expectedSessions += 1;
    const me = await (await request.get(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } })).json();
    expect(me.user.sessions).toHaveLength(expectedSessions);
    const session = me.user.sessions.at(-1);
    expect(session.correctAnswers, `el servidor corrige ${type}`).toBe(lesson.questions.length);
    expect(session.status).toBe('completed');
    expect(me.user.activeLessonProgress).toBeNull();
  }
});

test('una lección a medias se retoma tras cerrar sesión y las pantallas muestran los mismos datos', async ({ page, request }) => {
  const { email, token } = await registerThroughApi(request, 'Borrador');
  await signIn(page, email);
  await page.getByRole('button', { name: /Vocabulario básico/ }).first().click();
  await page.getByRole('radio', { name: 'Haus', exact: true }).click();
  await checkAndContinue(page);
  await expect(page.getByText('Pregunta 2 de 3').last()).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar lección' }).click();
  await expect(page.getByText('Retoma tu lección')).toBeVisible();

  // El borrador está en el servidor, con estado e inicio fijados por él.
  const draft = (await (await request.get(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } })).json()).user.activeLessonProgress;
  expect(draft.status).toBe('in_progress');
  expect(draft.questionIndex).toBe(1);
  expect(draft.submittedAnswers).toEqual(['Haus']);

  // Cerrar sesión borra la copia del dispositivo; al volver a entrar, el borrador llega del servidor.
  await page.getByRole('tab', { name: /Perfil/ }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await signIn(page, email);
  await expect(page.getByText('Retoma tu lección')).toBeVisible();
  await expect(page.getByText('Vas por la pregunta 2 de 3')).toBeVisible();
  await page.getByRole('button', { name: /Vocabulario básico/ }).first().click();
  await expect(page.getByText('Pregunta 2 de 3').last()).toBeVisible();
  for (const answer of ['Libro', 'Morgen']) {
    await page.getByRole('radio', { name: answer, exact: true }).click();
    await checkAndContinue(page);
  }
  await expect(page.getByText('100%')).toBeVisible();
  await page.getByRole('button', { name: 'Volver' }).click();

  // Inicio, Progreso y Perfil muestran lo mismo que guarda el servidor.
  const user = (await (await request.get(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } })).json()).user;
  expect(user.sessions).toHaveLength(1);
  expect(user.activeLessonProgress).toBeNull();
  await page.getByRole('tab', { name: /Inicio/ }).click();
  await expect(page.getByText('1 día aprendido')).toBeVisible();
  await expect(page.getByText('Retoma tu lección')).toHaveCount(0);
  await page.getByRole('tab', { name: /Progreso/ }).click();
  await expect(page.getByText(`${user.xp} XP`, { exact: true })).toBeVisible();
  await expect(page.getByText('Prácticas').locator('..').getByText(String(user.totalSessions), { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: /Perfil/ }).click();
  await expect(page.getByText(`${user.streak} días`, { exact: true })).toBeVisible();
  await expect(page.getByText('Palabras', { exact: true }).locator('..').getByText(String(user.learnedWords), { exact: true })).toBeVisible();

  // Descargar mis datos entrega la misma cuenta, sin contraseña.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar mis datos' }).click(),
  ]);
  const exported = JSON.parse(await (await import('node:fs/promises')).readFile(await download.path(), 'utf8'));
  expect(exported.user.email).toBe(email);
  expect(exported.user.sessions).toHaveLength(1);
  expect(JSON.stringify(exported)).not.toContain('passwordHash');
});

test('la sesión se recupera al recargar, avisa sin conexión y se cierra si el servidor la rechaza', async ({ page, request }) => {
  const { email, token } = await registerThroughApi(request, 'Sesión');
  await signIn(page, email);

  // Recargar renueva el token y mantiene la sesión.
  await page.reload();
  await expect(page.getByText('Hola, Sesión')).toBeVisible();

  // Sin conexión al abrir: se muestran los datos guardados con aviso, y Reintentar los actualiza.
  await page.route('**/api/auth/refresh', (route) => route.abort('internetdisconnected'));
  await page.reload();
  await expect(page.getByText(/Sin conexión\. Ves tus datos guardados/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Hola, Sesión')).toBeVisible();
  await page.unroute('**/api/auth/refresh');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByText(/Sin conexión\. Ves tus datos guardados/)).toHaveCount(0);

  // La cuenta se elimina desde otro dispositivo: al siguiente uso la app vuelve al inicio y lo explica.
  const removed = await request.delete(`${API}/auth/account`, { headers: { Authorization: `Bearer ${token}` }, data: { password } });
  expect(removed.ok()).toBeTruthy();
  await page.getByRole('tab', { name: /Perfil/ }).click();
  await page.getByRole('radio', { name: '10 minutos', exact: true }).click();
  await expect(page.getByText(/Tu sesión caducó/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Crear cuenta' })).toBeVisible();

  // Y al recargar con ese token ya inválido no queda sesión ni datos en el dispositivo.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Crear cuenta' })).toBeVisible();
  await expect(page.getByText(/Hola, Sesión/)).toHaveCount(0);
});

test('un repaso de palabras falladas se corrige en el servidor tal como se mostró y completa su reto', async ({ page, request }) => {
  const { email, token } = await registerThroughApi(request, 'Repaso');
  const auth = { headers: { Authorization: `Bearer ${token}` } };
  const vocabulary = (await (await request.get(`${API}/lessons/vocabulary-basics`)).json()).questions.slice(0, 2);
  const grammar = (await (await request.get(`${API}/lessons/by-activity/grammar-articles`)).json()).questions
    .filter((question) => (question.type || 'multiple-choice') === 'multiple-choice').slice(0, 2);
  expect(grammar).toHaveLength(2);
  for (const question of [...vocabulary, ...grammar]) {
    expect((await request.post(`${API}/progress/failed-word`, { ...auth, data: { question, correct: false } })).ok()).toBeTruthy();
  }

  await signIn(page, email);
  // El orden de repaso es un ajuste guardado en el servidor.
  await page.getByRole('tab', { name: /Perfil/ }).click();
  const mixSwitch = page.getByRole('switch', { name: 'Mezclar temas en los repasos' }).first();
  await expect(mixSwitch).toBeChecked();
  await mixSwitch.click();
  await expect.poll(async () => (await (await request.get(`${API}/auth/me`, auth)).json()).user.preferences.reviewOrder).toBe('priority');
  await mixSwitch.click();
  await expect.poll(async () => (await (await request.get(`${API}/auth/me`, auth)).json()).user.preferences.reviewOrder).toBe('interleaved');

  await page.getByRole('tab', { name: /Inicio/ }).click();
  await page.getByRole('button', { name: /Practica tus errores/ }).click();
  const pending = [...vocabulary, ...grammar];
  const shownOrder = [];
  for (let index = 0; index < 4; index += 1) {
    await expect(page.getByText(`Pregunta ${index + 1} de 4`).last()).toBeVisible();
    let current = null;
    for (const question of pending) {
      if (await page.getByRole('heading', { name: question.word, exact: true }).isVisible()) current = question;
    }
    expect(current, `pregunta ${index + 1} reconocible`).not.toBeNull();
    pending.splice(pending.indexOf(current), 1);
    shownOrder.push(vocabulary.includes(current) ? 'V' : 'G');
    await page.getByRole('radio', { name: current.answer, exact: true }).click();
    await checkAndContinue(page);
  }
  // Con el intercalado activo las categorías se alternan en pantalla.
  expect(shownOrder.join('')).toMatch(/^(VGVG|GVGV)$/);
  await expect(page.getByText('100%')).toBeVisible();
  await expect(page.getByText(/Reto completado: Segunda oportunidad/)).toBeVisible();
  await page.getByRole('button', { name: 'Volver' }).click();

  const user = (await (await request.get(`${API}/auth/me`, auth)).json()).user;
  expect(user.sessions).toHaveLength(1);
  expect(user.sessions[0].activityId).toBe('failed-words-review');
  expect(user.sessions[0].correctAnswers).toBe(4);
  expect(Object.keys(user.failedWords)).toHaveLength(0);
  const challenges = (await (await request.get(`${API}/achievements`, auth)).json()).weeklyChallenges;
  expect(challenges.find((challenge) => challenge.id === 'review-words').completed).toBe(true);
  // Progreso muestra los mismos retos que calcula el servidor.
  await page.getByRole('tab', { name: /Progreso/ }).click();
  for (const challenge of challenges) {
    await expect(page.getByText(challenge.description, { exact: true })).toBeVisible();
  }
});
