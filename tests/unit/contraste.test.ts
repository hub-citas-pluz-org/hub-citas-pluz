/* Contraste mínimo WCAG AA (4.5:1 para texto normal) de los colores de texto sobre sus fondos. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { STATUS_COLORS } from '../../src/lib/utils/status';

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const lum = (h: string) => { const [r, g, b] = hex(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const css = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');
const v = (name: string) => { const m = css.match(new RegExp('--' + name + ':\\s*(#[0-9A-Fa-f]{6})')); if (!m) throw new Error('Falta ' + name); return m[1]; };

describe('Contraste AA', () => {
  it('texto principal y secundario sobre fondo y tarjetas', () => {
    for (const bg of [v('bg'), v('card'), v('primary-50')]) {
      expect(ratio(v('text'), bg)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v('muted'), bg)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('texto blanco sobre el azul principal (botones)', () => {
    for (const c of [v('primary'), v('primary-600'), v('primary-pressed'), v('primary-alt')]) expect(ratio('#FFFFFF', c)).toBeGreaterThanOrEqual(4.5);
  });
  it('colores de estado sobre su fondo y sobre blanco', () => {
    for (const k of ['red', 'amber', 'green', 'blue', 'violet', 'orange']) {
      expect(ratio(v(k), v(k + '-50'))).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v(k), '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('chips de estado en dos tonos', () => {
    for (const [s, c] of Object.entries(STATUS_COLORS)) expect(ratio(c.fg, c.bg), s).toBeGreaterThanOrEqual(4.5);
  });
});
