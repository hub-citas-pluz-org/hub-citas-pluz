import { expect, type Page } from '@playwright/test';

/* Cuentas de prueba del modo sin servidor (documentadas en el README). */
export const PASSWORD = 'Prueba2026!';
export const USERS = { pluz: 'pluz@hubcitas.test', contratista: 'contratista.a@hubcitas.test', tecnico: 'tecnico.a1@hubcitas.test' } as const;
export const ROLE_LABEL = { pluz: 'Pluz', contratista: 'Contratista', tecnico: 'Técnico' } as const;

export async function login(page: Page, role: keyof typeof USERS) {
  await page.goto('./');
  await page.getByRole('button', { name: new RegExp('^' + ROLE_LABEL[role]) }).click();
  await page.locator('#login-user').fill(USERS[role]);
  await page.locator('#login-pass').fill(PASSWORD);
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

export async function noHorizontalOverflow(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
}
