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
