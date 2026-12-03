/* Validaciones del formulario del cliente. Devuelven el mensaje de error en lenguaje simple,
 * o null si el dato es válido. Se prueban en tests/unit/validacion.test.ts. */

export const normalizeSpaces = (s: string) => s.replace(/\s+/g, ' ').trim();

export function validateName(v: string): string | null {
  const s = normalizeSpaces(v);
  if (!s) return 'Escribe tu nombre completo.';
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ' .-]+$/.test(s)) return 'Usa solo letras en tu nombre.';
  const parts = s.split(' ').filter((p) => p.replace(/[.'-]/g, '').length >= 2);
  if (parts.length < 2) return 'Escribe tu nombre y al menos un apellido.';
  if (s.length > 80) return 'El nombre es demasiado largo.';
  return null;
}

/* DNI peruano: 8 dígitos, sin todos iguales ni secuencias obvias. */
export function validateDni(v: string): string | null {
  const s = v.trim();
  if (!s) return 'Escribe tu DNI.';
  if (!/^\d+$/.test(s)) return 'El DNI solo tiene números.';
  if (s.length !== 8) return 'El DNI tiene 8 dígitos.';
  if (/^(\d)\1{7}$/.test(s) || s === '12345678' || s === '87654321') return 'Revisa tu DNI: parece incompleto.';
  return null;
}

/* Celular peruano: 9 dígitos y empieza con 9. Acepta +51, espacios y guiones. */
export function normalizePhone(v: string): string {
  let s = v.replace(/[\s()-]/g, '');
  if (s.startsWith('+51')) s = s.slice(3);
  else if (s.startsWith('0051')) s = s.slice(4);
  else if (s.length === 11 && s.startsWith('51')) s = s.slice(2);
  return s;
}
export function validatePhone(v: string): string | null {
  const s = normalizePhone(v);
  if (!s) return 'Escribe tu número de celular.';
  if (!/^\d+$/.test(s)) return 'El celular solo tiene números.';
  if (s.length !== 9) return 'El celular tiene 9 dígitos.';
  if (!s.startsWith('9')) return 'El celular empieza con 9.';
  if (/^9(\d)\1{7}$/.test(s)) return 'Revisa tu número de celular.';
  return null;
}
export const formatPhone = (s: string) => normalizePhone(s).replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3');

export function validateAddress(v: string): string | null {
  const s = normalizeSpaces(v);
  if (!s) return 'Escribe la dirección del predio.';
  if (s.length < 8) return 'La dirección es muy corta. Incluye calle o avenida y número.';
  if (!/\d/.test(s) && !/\b(mz|lt|lote|manzana|s\/n)\b/i.test(s)) return 'Incluye el número, o la manzana y el lote.';
  if (s.length > 120) return 'La dirección es demasiado larga.';
  return null;
}

export const validateOtp = (v: string): string | null => (/^\d{6}$/.test(v.trim()) ? null : 'El código tiene 6 dígitos.');
export const validateVisitCode = (v: string): string | null => (/^\d{4}$/.test(v.trim()) ? null : 'El código de visita tiene 4 dígitos.');

/* Distancia en metros entre dos puntos (haversine). */
export function meters(a: [number, number], b: [number, number]): number {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/* ¿El punto está dentro del polígono? (ray casting; polígono en [lat, lng]). */
export function inPolygon(p: [number, number], poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i], [yj, xj] = poly[j];
    if ((yi > p[0]) !== (yj > p[0]) && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/* Distrito de cobertura al que pertenece el punto, o null si está fuera. */
export function districtOf(p: [number, number], districts: Record<string, [number, number][]>): string | null {
  for (const [name, poly] of Object.entries(districts)) if (inPolygon(p, poly)) return name;
  return null;
}

/* Código de visita de 4 dígitos (no empieza en 0 para que no se pierda al copiarlo). */
export const visitCode = () => String(1000 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9000));
