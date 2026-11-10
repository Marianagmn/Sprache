import { expect, test } from '@playwright/test';

async function createLocalAccount(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByLabel('Nombre').fill('Filter Tester');
  await page.getByLabel('Correo electrónico').fill(`filters-${Date.now()}@example.com`);
  await page.getByLabel('Contraseña').fill('lernen123');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Empezar desde lo básico sin evaluación' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Crear perfil' }).click();
  await page.getByRole('tab', { name: /Actividades/ }).click();
}

test('combina nivel y categoría, muestra vacío y permite cambiar nivel', async ({ page }) => {
  await createLocalAccount(page);

  await page.getByRole('radio', { name: 'Filtrar por nivel: A1 · Inicial' }).click();
  await page.getByRole('radio', { name: 'Filtrar por categoría: Lectura' }).click();
  await expect(page.getByRole('button', { name: /Lectura: La ciudad/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Lectura: Café y amigos/ })).toHaveCount(0);

  await page.getByRole('radio', { name: 'Filtrar por categoría: Vocabulario' }).click();
  await expect(page.getByRole('button', { name: /Vocabulario básico/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Lectura: La ciudad/ })).toHaveCount(0);

  await page.getByRole('radio', { name: 'Filtrar por nivel: B2 · Intermedio Alto' }).click();
  await expect(page.getByText('No hay lecciones en este nivel')).toBeVisible();

  await page.getByRole('radio', { name: 'Filtrar por categoría: Todas' }).click();
  await expect(page.getByRole('button', { name: /Lectura: La ciudad/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Lectura:.*B2/ }).first()).toBeVisible();
});
