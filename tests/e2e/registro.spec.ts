/* Flujo completo del cliente desde el QR: consentimiento → datos → OTP → dirección → horario →
 * resumen → código de visita, y la cita aparece para Pluz. */
import { expect, test } from '@playwright/test';

test('el cliente agenda su visita desde el QR', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: -12.045, longitude: -76.97 });
  await page.goto('./#/agendar?src=qr&campana=jurado');
  await page.getByRole('button', { name: 'Empezar' }).click();
  await expect(page.getByText('Para agendar necesitamos tu autorización.')).toBeVisible();
  await page.getByText('Autorizo el uso de mis datos para agendar').click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.fill('#reg-name', 'Ana'); await page.keyboard.press('Enter');
  await expect(page.getByText('Escribe tu nombre y al menos un apellido.')).toBeVisible();
  await page.fill('#reg-name', 'Ana Torres Quispe'); await page.keyboard.press('Enter');
  await page.fill('#reg-dni', '1234'); await page.keyboard.press('Enter');
  await expect(page.getByText('El DNI tiene 8 dígitos.')).toBeVisible();
  await page.fill('#reg-dni', '45678912'); await page.keyboard.press('Enter');
  await page.fill('#reg-phone', '887654321'); await page.keyboard.press('Enter');
  await expect(page.getByText('El celular empieza con 9.')).toBeVisible();
  await page.fill('#reg-phone', '987 654 321'); await page.keyboard.press('Enter');
  const code = (await page.locator('.reg-sim strong').textContent())!;
  await page.fill('#reg-otp', '000000'); await page.keyboard.press('Enter');
  await expect(page.getByText(/El código no coincide/)).toBeVisible();
  await page.fill('#reg-otp', code); await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Usar mi ubicación actual' }).click();
  await expect(page.getByText(/Predio en/)).toBeVisible();
  await page.fill('#reg-address', 'Av. Los Frutales 245'); await page.keyboard.press('Enter');
  await page.locator('.reg-options .msg-opt').first().click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Confirmar mi visita' }).click();
  await expect(page.getByText('¡Listo! Tu visita quedó confirmada.')).toBeVisible();
  await expect(page.locator('.visit-code strong')).toHaveText(/^\d{4}$/);
  await page.getByRole('button', { name: 'Ver o cambiar mi cita' }).click();
  await expect(page.getByText('Código de visita').first()).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hubcitas:citas')!).appts.filter((a: { origin?: string }) => a.origin === 'qr'));
  expect(saved).toHaveLength(1);
  expect(saved[0].campaign).toBe('jurado');
  expect(saved[0].status).toBe('Confirmada');
});
