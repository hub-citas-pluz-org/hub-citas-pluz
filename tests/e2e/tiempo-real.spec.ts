/* Tiempo real (modo en memoria): un cambio hecho en una pestaña aparece en otra en menos de 2 s. */
import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('lo que confirma el cliente aparece en la pestaña de Pluz en menos de 2 segundos', async ({ context, page, isMobile }) => {
  test.skip(!!isMobile, 'Basta con probarlo una vez');
  await login(page, 'pluz');
  await page.getByRole('navigation', { name: 'Menú principal' }).getByRole('button', { name: 'Citas', exact: true }).click();
  await page.locator('#f-q').fill('1041');
  const fila = page.locator('tbody tr', { hasText: 'FT-2026-1041' });
  await expect(fila).toContainText('Franja ofrecida');

  const cliente = await context.newPage();
  await cliente.goto('./#/c/c8Kx2Q');
  await cliente.getByRole('button', { name: 'Confirmo este horario' }).click();
  await expect(cliente.getByText('¡Listo! Tu visita está confirmada.')).toBeVisible();

  const t0 = Date.now();
  await expect(fila).toContainText('Confirmada', { timeout: 2000 });
  expect(Date.now() - t0).toBeLessThan(2000);
});
