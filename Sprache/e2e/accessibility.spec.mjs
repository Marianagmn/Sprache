import { expect, test } from '@playwright/test';

/**
 * Auditoría automática de accesibilidad en las pantallas principales (RNF-021–028):
 * nombre accesible y tamaño táctil mínimo de cada control, y composición en pantalla pequeña.
 */
const MIN_TARGET = 44;

async function createAccount(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByLabel('Nombre').fill('Accesible');
  await page.getByLabel('Correo electrónico').fill(`a11y-${Date.now()}@example.com`);
  await page.getByRole('textbox', { name: 'Contraseña' }).fill('lernen123');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Empezar desde lo básico sin evaluación' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Crear perfil' }).click();
  await expect(page.getByText(/Hola, Accesible/)).toBeVisible();
}

/** Controles visibles sin nombre accesible o con menos de 44 px en alguna dimensión. */
function auditControls(page) {
  return page.evaluate((minimum) => {
    const selector = '[role="button"],[role="radio"],[role="tab"],[role="switch"],[role="link"],[role="checkbox"],button,a[href],input,textarea';
    const problems = [];
    let inspected = 0;
    document.querySelectorAll(selector).forEach((element) => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const visible = box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none'
        && box.bottom > 0 && box.top < innerHeight && !element.closest('[aria-hidden="true"]');
      if (!visible || element.getAttribute('aria-disabled') === 'true' || element.disabled) return;
      inspected += 1;
      // El interruptor nativo de react-native-web es un input transparente sobre su pista: se mide el contenedor.
      const measured = element.matches('input[role="switch"]') ? element.parentElement.parentElement.getBoundingClientRect() : box;
      const name = (element.getAttribute('aria-label') || element.getAttribute('placeholder') || element.textContent || '').trim();
      const label = name || element.outerHTML.slice(0, 80);
      if (!name) problems.push(`sin nombre accesible: ${label}`);
      if (Math.min(measured.width, measured.height) < minimum - 0.5) {
        problems.push(`táctil ${Math.round(measured.width)}×${Math.round(measured.height)}: ${label.slice(0, 60)}`);
      }
    });
    const overflow = document.documentElement.scrollWidth - innerWidth;
    if (overflow > 1) problems.push(`desbordamiento horizontal de ${overflow}px`);
    return { problems: [...new Set(problems)], inspected };
  }, MIN_TARGET);
}

const screens = [
  ['Inicio', async (page) => { await page.getByRole('tab', { name: /Inicio/ }).click(); }],
  ['Actividades', async (page) => { await page.getByRole('tab', { name: 'Explorar actividades' }).click(); await expect(page.getByText('Actividades').first()).toBeVisible(); }],
  ['Progreso', async (page) => { await page.getByRole('tab', { name: /Progreso/ }).click(); await expect(page.getByText('Tu Progreso')).toBeVisible(); }],
  ['Perfil', async (page) => { await page.getByRole('tab', { name: /Perfil/ }).click(); await expect(page.getByText('Tu Perfil')).toBeVisible(); }],
  ['Privacidad', async (page) => { await page.getByRole('tab', { name: /Perfil/ }).click(); await page.getByRole('button', { name: 'Privacidad y datos' }).click(); await expect(page.getByText('Lo que no hacemos')).toBeVisible(); }],
  ['Lección', async (page) => { await page.getByRole('button', { name: 'Volver', exact: true }).click(); await page.getByRole('tab', { name: /Inicio/ }).click(); await page.getByRole('button', { name: /Vocabulario básico/ }).first().click(); await expect(page.getByText(/Pregunta 1 de/).first()).toBeVisible(); }],
];

for (const viewport of [{ width: 412, height: 900 }, { width: 320, height: 568 }]) {
  test(`controles con nombre y tamaño táctil suficiente a ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    await createAccount(page);
    const report = {};
    for (const [name, open] of screens) {
      await open(page);
      // Se revisa la pantalla entera, tramo a tramo.
      const first = await auditControls(page);
      const problems = new Set(first.problems);
      let inspected = first.inspected;
      for (let step = 0; step < 6; step += 1) {
        await page.mouse.wheel(0, viewport.height * 0.8);
        await page.waitForTimeout(120);
        const next = await auditControls(page);
        next.problems.forEach((problem) => problems.add(problem));
        inspected = Math.max(inspected, next.inspected);
      }
      expect(inspected, `controles revisados en ${name}`).toBeGreaterThanOrEqual(name === "Privacidad" ? 1 : 4);
      if (problems.size) report[name] = [...problems];
    }
    expect(report).toEqual({});
  });
}

test('el texto ampliado al 200 % no se corta ni se sale de la pantalla', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 900 });
  await createAccount(page);
  // Equivale a duplicar el tamaño de letra del sistema: el mismo contenido en la mitad de ancho útil.
  await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
  for (const [name, open] of screens.slice(0, 4)) {
    await open(page);
    const clipped = await page.evaluate(() => {
      const issues = [];
      document.querySelectorAll('[dir="auto"]').forEach((element) => {
        const box = element.getBoundingClientRect();
        // Las etiquetas de la barra de pestañas se ocultan con letra grande (quedan los iconos con su nombre accesible).
        if (!box.width || !element.textContent.trim() || element.closest('[role="tab"]')) return;
        if (element.scrollWidth - element.clientWidth > 2 && getComputedStyle(element).overflow !== 'visible') {
          issues.push(`texto recortado: ${element.textContent.trim().slice(0, 40)}`);
        }
      });
      const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      if (overflow > 2) issues.push(`desbordamiento horizontal de ${overflow}px`);
      return [...new Set(issues)];
    });
    expect(clipped, name).toEqual([]);
  }
});
