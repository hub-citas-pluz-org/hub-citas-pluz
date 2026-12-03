/* Compartir ubicación del técnico cada 5 s (watchPosition + envío a Pluz, contratista y al
 * cliente cuya visita está "En camino"). */
import { useEffect, useRef, useState } from 'react';
import { useHub } from '../../app/domain';
import { Icon } from '../../components/ui/Icon';
import type { ContractorId } from '../../lib/data/constants';

export function ShareLocation({ contractor, crew }: { contractor: ContractorId; crew: string }) {
  const { backend, store } = useHub();
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState('');
  const last = useRef<GeolocationPosition | null>(null);
  useEffect(() => {
    if (!on) return;
    if (!navigator.geolocation) { setMsg('Este equipo no permite compartir la ubicación.'); setOn(false); return; }
    const w = navigator.geolocation.watchPosition((p) => { last.current = p; setMsg(''); }, () => setMsg('Activa el GPS y el permiso de ubicación.'), { enableHighAccuracy: true, maximumAge: 5000 });
    const send = () => {
      const p = last.current; if (!p) return;
      const cur = store.state.appts.find((a) => a.contractor === contractor && a.crew === crew && a.status === 'En camino');
      backend.publishPosition({ contractor, crew, lat: p.coords.latitude, lng: p.coords.longitude, at: new Date().toISOString(), apptId: cur?.id });
    };
    const t = setInterval(send, 5000);
    return () => { navigator.geolocation.clearWatch(w); clearInterval(t); };
  }, [on, backend, store, contractor, crew]);
  return (
    <label className="check share-loc"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /><Icon name="nav" /> Compartir mi ubicación (cada 5 s){msg ? <span className="reg-err small"> {msg}</span> : null}</label>
  );
}
