import { expect, test } from '@playwright/test';

async function createLocalAccount(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByLabel('Nombre').fill('Filter Tester');
  await page.getByLabel('Correo electrónico').fill(`filters-${Date.now()}@example.com`);
  await page.getByRole('textbox', { name: 'Contraseña' }).fill('lernen123');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Empezar desde lo básico sin evaluación' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Crear perfil' }).click();
  await page.getByRole('tab', { name: 'Explorar actividades' }).click();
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

  // B2 no tiene vocabulario: en vez de una lista vacía, la categoría vuelve a "Todas" y el filtro vacío se oculta.
  await page.getByRole('radio', { name: 'Filtrar por nivel: B2 · Intermedio Alto' }).click();
  await expect(page.getByRole('radio', { name: 'Filtrar por categoría: Todas' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: /Filtrar por categoría: Vocabulario/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Lectura: La ciudad/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Nivel: B2/ }).first()).toBeVisible();

  // Las secciones siguen el orden pedagógico y las largas se pueden desplegar.
  await page.getByRole('radio', { name: 'Filtrar por nivel: A1 · Inicial' }).click();
  await expect(page.getByRole('button', { name: /Vocabulario básico/ })).toBeVisible();
  await page.getByRole('button', { name: /Mostrar las \d+ lecciones de Vocabulario/ }).click();
  await expect(page.getByRole('button', { name: 'Mostrar menos lecciones de Vocabulario' })).toBeVisible();
});
