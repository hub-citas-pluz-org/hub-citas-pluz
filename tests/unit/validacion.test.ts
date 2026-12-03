import { describe, expect, it } from 'vitest';
import { districtOf, normalizePhone, validateAddress, validateDni, validateName, validateOtp, validatePhone } from '../../src/lib/validation';
import { funnel, kpis } from '../../src/features/reportes/metrics';
import { dueReminder } from '../../src/lib/notifications/reminders';
import type { Appt, FunnelEvent } from '../../src/lib/rules/types';

describe('validaciones del cliente', () => {
  it('nombre', () => {
    expect(validateName('Ana')).toMatch(/apellido/);
    expect(validateName('Ana 123')).toMatch(/letras/);
    expect(validateName('  Ana   Torres ')).toBeNull();
  });
  it('DNI', () => {
    expect(validateDni('1234567')).toMatch(/8 dígitos/);
    expect(validateDni('11111111')).toMatch(/Revisa/);
    expect(validateDni('4567a912')).toMatch(/números/);
    expect(validateDni('45678912')).toBeNull();
  });
  it('celular', () => {
    expect(normalizePhone('+51 987-654-321')).toBe('987654321');
    expect(validatePhone('887654321')).toMatch(/empieza con 9/);
    expect(validatePhone('98765432')).toMatch(/9 dígitos/);
    expect(validatePhone('+51 987 654 321')).toBeNull();
  });
  it('dirección y código', () => {
    expect(validateAddress('Calle')).toMatch(/corta/);
    expect(validateAddress('Av. Los Frutales sin numero')).toMatch(/número/);
    expect(validateAddress('Mz. B Lt. 12 Los Pinos')).toBeNull();
    expect(validateOtp('12345')).not.toBeNull();
    expect(validateOtp('123456')).toBeNull();
  });
  it('distrito por polígono', () => {
    const sq: [number, number][] = [[0, 0], [0, 1], [1, 1], [1, 0]];
    expect(districtOf([0.5, 0.5], { Ate: sq })).toBe('Ate');
    expect(districtOf([2, 2], { Ate: sq })).toBeNull();
  });
});

describe('reportes y recordatorios', () => {
  const ev = (session: string, step: string, type: FunnelEvent['type'] = 'paso'): FunnelEvent => ({ session, origin: 'qr', campaign: 'jurado', step, type, at: '2026-12-03T10:00:00Z' });
  it('embudo cuenta sesiones por paso', () => {
    const f = funnel([ev('a', 'inicio', 'inicio'), ev('a', 'name'), ev('a', 'fin', 'fin'), ev('b', 'inicio', 'inicio'), ev('b', 'name')]);
    expect(f.started).toBe(2);
    expect(f.done).toBe(1);
    expect(f.rate).toBe(0.5);
  });
  it('kpis y recordatorio 24 h', () => {
    const base = { status: 'Realizada', requested: '2026-12-01', date: '2026-12-02', slot: '08:00–10:00', verified: true } as unknown as Appt;
    expect(kpis([base]).verifiedRate).toBe(1);
    const a = { ...base, status: 'Confirmada', date: '2026-12-04', verified: false } as Appt;
    expect(dueReminder(a, new Date('2026-12-03T10:00:00-05:00'))).toBe('24h');
    expect(dueReminder(a, new Date('2026-12-04T06:00:00-05:00'))).toBe('2h');
    expect(dueReminder(a, new Date('2026-12-02T10:00:00-05:00'))).toBeNull();
  });
});
