/* Capturas para el Pull Request (1440 px y 390 px). Solo usa las citas ficticias del sistema.
 * Se ejecuta con: CAPTURAS=1 npx playwright test capturas */
import { test, type Page } from '@playwright/test';
import { login } from './helpers';

test.skip(!process.env.CAPTURAS, 'Solo cuando se piden capturas (CAPTURAS=1).');
test.describe.configure({ mode: 'serial' });

const shot = async (page: Page, name: string, full = false) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `docs/capturas/${test.info().project.name}-${name}.png`, fullPage: full });
};
const waitMap = async (page: Page) => {
  await page.locator('.maplibregl-canvas').first().waitFor();
  await page.waitForTimeout(3000); // tiempo para que cargue el mapa base (o el mapa de calles propio si no hay conexión)
};
const go = async (page: Page, label: string) => {
  const toggle = page.locator('.nav-toggle');
  if (await toggle.isVisible()) await toggle.click();
  await page.getByRole('button', { name: label, exact: true }).click();
};

test('inicio de sesión', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^Pluz/ }).click();
  await shot(page, '01-login');
});

test('Pluz', async ({ page }) => {
  await login(page, 'pluz');
  await page.getByRole('heading', { name: 'Resumen', level: 1 }).waitFor();
  await shot(page, '02-pluz-resumen');
  await go(page, 'Citas');
  await shot(page, '03-pluz-citas');
  await page.locator('table tbody tr').first().click();
  await waitMap(page);
  await shot(page, '04-pluz-detalle');
  await page.keyboard.press('Escape');
  await go(page, 'Mapa de citas');
  await waitMap(page);
  await shot(page, '05-pluz-mapa');
});

test('Contratista', async ({ page }) => {
  await login(page, 'contratista');
  await page.getByRole('heading', { name: 'Agenda', level: 1 }).waitFor();
  await shot(page, '06-contratista-agenda');
  await go(page, 'Rutas');
  await page.getByRole('combobox', { name: 'Escenario' }).selectOption('ampliado');
  await page.locator('.metric-grid').waitFor();
  await waitMap(page);
  await page.locator('.metric-grid').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, document.querySelector('.metric-grid')!.getBoundingClientRect().top - 80));
  await shot(page, '07-contratista-rutas');
});

test('Técnico', async ({ page }) => {
  await login(page, 'tecnico');
  await page.getByRole('heading', { name: 'Ruta de hoy' }).waitFor();
  await shot(page, '08-tecnico-ruta');
});

test('Cliente', async ({ page }) => {
  await page.goto('./#/c/c8Kx2Q');
  await waitMap(page);
  await shot(page, '09-cliente-enlace');
});
