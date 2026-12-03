/* Logo provisional "Agentica" (texto + ícono). No usa el logo ni la marca de PLUZ.
 * Ícono: calendario con marca de verificación en azul marino; el punto amarillo y la
 * línea verde son los únicos acentos (detalles pequeños). */
export const BRAND_NAME = 'Agentica';

export function LogoMark({ className = 'logo-mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <rect x="2" y="2" width="44" height="44" rx="12" fill="#162D59" />
      <rect x="12" y="15" width="24" height="20" rx="4" fill="none" stroke="#FFFFFF" strokeWidth="2.6" />
      <path d="M17 11v7 M31 11v7" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M18 26.5l4 4 8-8" fill="none" stroke="#CFD9E9" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="37.5" cy="10.5" r="3.5" fill="#F2B705" />
      <path d="M14 39.5h20" stroke="#2E9E5B" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ sub, size = 'md' }: { sub?: string; size?: 'md' | 'lg' }) {
  return (
    <span className={'logo' + (size === 'lg' ? ' logo-lg' : '')}>
      <LogoMark />
      <span className="logo-text">
        <span className="logo-name">{BRAND_NAME}</span>
        {sub ? <span className="logo-sub">{sub}</span> : null}
      </span>
    </span>
  );
}
