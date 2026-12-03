/* Barras horizontales simples (accesibles: cada fila lleva su número). */
export function Bars({ rows, total, unit = '' }: { rows: [string, number][]; total?: number; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  if (!rows.length) return <p className="muted small">Aún no hay datos.</p>;
  return (
    <ul className="bars">
      {rows.map(([k, v]) => (
        <li key={k}>
          <span className="bars-label">{k}</span>
          <span className="bars-track"><span className="bars-fill" style={{ width: (v / max) * 100 + '%' }} /></span>
          <span className="bars-num">{v}{unit}{total ? <span className="muted"> · {Math.round((v / total) * 100)}%</span> : null}</span>
        </li>
      ))}
    </ul>
  );
}
