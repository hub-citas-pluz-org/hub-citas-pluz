import type { ReactNode, SelectHTMLAttributes } from 'react';

export function Field({ label, hint, children, error }: { label: ReactNode; hint?: ReactNode; error?: boolean; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint ? <span className="field-hint" style={error ? { color: 'var(--red)' } : undefined}>{hint}</span> : null}
    </label>
  );
}

export type Option = string | [string, string];
export function Select({ options, value, onChange, ...rest }: { options: Option[]; value: string; onChange: (v: string) => void } & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value'>) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      {options.map((x) => {
        const [v, l] = Array.isArray(x) ? x : [x, x];
        return <option key={v} value={v}>{l}</option>;
      })}
    </select>
  );
}
