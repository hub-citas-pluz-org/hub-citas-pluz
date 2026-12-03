/* Pruebas de humo: inicio de sesión por rol, enlace del cliente, textos prohibidos y 390 px sin
 * desbordes horizontales. */
import { expect, test } from '@playwright/test';
import { login, noHorizontalOverflow } from './helpers';

const PROHIBIDOS = [/datos de ejemplo/i, /prototipo/i, /\bdemo\b/i, /cambiar de rol/i, /vecina/i, /¿qué se puede demostrar\?/i, /\bv\d+\.\d+/];

async function sinTextosProhibidos(page: import('@playwright/test').Page) {
  const text = await page.locator('body').innerText();
  for (const re of PROHIBIDOS) expect(text, 'texto prohibido: ' + re).not.toMatch(re);
}

test('el inicio de sesión no trae credenciales precargadas y valida el rol', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Ingresa a tu espacio' })).toBeVisible();
  await expect(page.locator('#login-user')).toHaveValue('');
  await expect(page.locator('#login-pass')).toHaveValue('');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('alert')).toContainText('Elige tu rol');
  await page.getByRole('button', { name: 'Mostrar contraseña' }).click();
  await expect(page.locator('#login-pass')).toHaveAttribute('type', 'text');
  await sinTextosProhibidos(page);
  await noHorizontalOverflow(page);
});

test('Pluz: resumen, citas y cerrar sesión', async ({ page }) => {
  await login(page, 'pluz');
  await expect(page.getByRole('heading', { name: 'Resumen', level: 1 })).toBeVisible();
  await sinTextosProhibidos(page);
  await noHorizontalOverflow(page);
  await page.getByRole('button', { name: /Menú de usuario/ }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Ingresa a tu espacio' })).toBeVisible();
});

test('Pluz: el DNI llega enmascarado y «Ver DNI» lo muestra', async ({ page, isMobile }) => {
  await login(page, 'pluz');
  await expect(page.getByRole('heading', { name: 'Resumen', level: 1 })).toBeVisible();
  if (isMobile) await page.getByRole('button', { name: 'Abrir menú' }).click();
  await page.getByRole('navigation', { name: 'Menú principal' }).getByRole('button', { name: 'Citas', exact: true }).click();
  await page.locator('#f-q').fill('1041');
  await page.locator('tbody tr', { hasText: 'FT-2026-1041' }).click();
  await expect(page.getByText('****8731')).toBeVisible();
  expect(await page.locator('body').innerText()).not.toMatch(/45128731/);
  await page.getByRole('button', { name: 'Ver DNI' }).click();
  await expect(page.getByText('45128731')).toBeVisible();
});

test('Contratista: agenda sin DNI', async ({ page }) => {
  await login(page, 'contratista');
  await expect(page.getByRole('heading', { name: 'Agenda', level: 1 })).toBeVisible();
  const text = await page.locator('body').innerText();
  expect(text).not.toMatch(/\bDNI\b/);
  expect(text).not.toMatch(/\b\d{8}\b/);
  await sinTextosProhibidos(page);
  await noHorizontalOverflow(page);
});

test('Técnico: ruta de hoy', async ({ page }) => {
  await login(page, 'tecnico');
  await expect(page.getByRole('heading', { name: 'Ruta de hoy' })).toBeVisible();
  expect(await page.locator('body').innerText()).not.toMatch(/\bDNI\b/);
  await sinTextosProhibidos(page);
  await noHorizontalOverflow(page);
});

test('Cliente: el enlace único abre sin iniciar sesión y sin botón de volver', async ({ page }) => {
  await page.goto('./#/c/c8Kx2Q');
  await expect(page.getByRole('heading', { name: /^Hola,/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Volver' })).toHaveCount(0);
  expect(await page.locator('body').innerText()).not.toMatch(/\bDNI\b/);
  await sinTextosProhibidos(page);
  await noHorizontalOverflow(page);
});

test('Cliente: enlace no válido', async ({ page }) => {
  await page.goto('./#/c/NOEXISTE');
  await expect(page.getByText('Enlace no válido')).toBeVisible();
});
