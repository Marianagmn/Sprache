import { expect, test } from '@playwright/test';

test('registro, pestañas, rutas de aprendizaje, reanudación tras reinicio y logout', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Aprende alemán en minutos cada día.')).toBeVisible();

  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByLabel('Nombre').fill('E2E Learner');
  await page.getByLabel('Correo electrónico').fill(`e2e-${Date.now()}@example.com`);
  await page.getByRole('textbox', { name: 'Contraseña' }).fill('lernen123');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Empezar desde lo básico sin evaluación' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('radio', { name: '5 min. Una práctica breve' }).click();
  await page.getByRole('button', { name: 'Crear perfil' }).click();

  await expect(page.getByText(/Hola, E2E Learner/)).toBeVisible();
  await expect(page.getByRole('tab', { name: /Inicio/ })).toBeVisible();

  await page.getByRole('tab', { name: 'Explorar actividades' }).click();
  await expect(page.getByText('Elige un nivel y una categoría. Lo pendiente aparece primero.')).toBeVisible();
  await page.getByRole('tab', { name: /Progreso/ }).click();
  await expect(page.getByText('Tu Progreso')).toBeVisible();
  await page.getByRole('tab', { name: /Perfil/ }).click();
  await expect(page.getByText('Tu Perfil')).toBeVisible();
  await page.getByRole('tab', { name: /Inicio/ }).click();

  await page.getByRole('button', { name: 'Mostrar otras formas de aprender' }).click();
  await page.getByRole('button', { name: 'Lecturas' }).click();
  await expect(page.getByText('Lecturas en alemán')).toBeVisible();
  await page.getByRole('button', { name: 'Volver a la pantalla anterior' }).click();
  await expect(page.getByText(/Hola, E2E Learner/)).toBeVisible();

  await page.getByRole('button', { name: /Vocabulario básico/ }).first().click();
  await expect(page.getByText(/Pregunta 1 de/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar lección' }).click();
  await expect(page.getByText('Retoma tu lección')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Retoma tu lección')).toBeVisible();
  await page.getByRole('button', { name: /Vocabulario básico/ }).first().click();
  await expect(page.getByText(/Pregunta 1 de/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar lección' }).click();

  await page.getByRole('tab', { name: /Perfil/ }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByText('Aprende alemán en minutos cada día.')).toBeVisible();
});