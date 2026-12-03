import { CREW_COLORS, LV } from '../../lib/geo/map-layers';

export function MapLegend({ traffic = true, crews, alt }: { traffic?: boolean; crews?: string[]; alt?: boolean }) {
  return (
    <div className="map-legend" aria-label="Leyenda del mapa">
      {traffic ? <><span><i className="lg-line" style={{ background: LV.fluido }} />Tráfico fluido</span><span><i className="lg-line" style={{ background: LV.moderado }} />Moderado</span><span><i className="lg-line" style={{ background: LV.denso }} />Denso</span></> : null}
      {crews ? crews.map((c, i) => <span key={c}><i className="lg-line lg-thick" style={{ background: CREW_COLORS[i] }} />{c}</span>) : <span><i className="lg-line lg-thick lg-route" />Ruta optimizada (con flechas de sentido)</span>}
      {alt ? <span><i className="lg-line lg-alt" />Ruta alternativa</span> : null}
      <span><i className="lg-pin" />Parada y hora de llegada</span><span><i className="lg-box">A</i>Salida</span><span><i className="lg-box lg-b">B</i>Llegada</span>
      {crews ? <span><i className="lg-circle" />Zona de cada cuadrilla</span> : null}<span><i className="lg-zone" />Límite de distrito</span>
    </div>
  );
}
