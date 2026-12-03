/* Aviso de privacidad (Ley N.° 29733 de Protección de Datos Personales y su reglamento). */
import { Icon } from '../../components/ui/Icon';
import { Logo } from '../../components/ui/Logo';

export default function Privacidad() {
  return (
    <div className="client-page">
      <header className="client-top"><Logo sub="Aviso de privacidad" /></header>
      <main id="main" className="client-main prose" tabIndex={-1}>
        <section className="client-card">
          <h1>Aviso de privacidad</h1>
          <p className="small muted">Versión 2026-12 · Proyecto académico del Equipo 10 · Open Lab UPC. No es un canal oficial de Pluz Energía.</p>
          <h2>¿Qué datos pedimos?</h2>
          <p>Nombre completo, DNI, número de celular, dirección y ubicación del predio, y el horario que elijas para la visita.</p>
          <h2>¿Para qué?</h2>
          <ul>
            <li>Agendar, confirmar y realizar la visita técnica de factibilidad.</li>
            <li>Enviarte recordatorios, solo si lo autorizas.</li>
            <li>Medir, sin datos personales, cuántas personas completan el formulario (estadísticas del proyecto).</li>
          </ul>
          <h2>¿Quién los ve?</h2>
          <p>Tu DNI completo solo lo ve el equipo de Pluz y queda cifrado en la base de datos; cada consulta queda registrada. El contratista y el técnico ven tu nombre, dirección, horario y celular para poder llegar, nunca tu DNI.</p>
          <h2>¿Cuánto tiempo?</h2>
          <p>Hasta 30 días después de terminado el proyecto; luego se eliminan.</p>
          <h2>Tus derechos (ARCO)</h2>
          <p>Puedes acceder, rectificar, cancelar u oponerte al uso de tus datos. Desde tu enlace personal puedes <strong>borrar tus datos</strong> en cualquier momento, o escribirnos a <a href="mailto:agentica728@gmail.com">agentica728@gmail.com</a>.</p>
          <p className="small muted"><Icon name="shield" />Responsable: Equipo 10 (Agentica), Open Lab UPC, Lima.</p>
          <p><a href="javascript:history.back()">Volver</a></p>
        </section>
      </main>
    </div>
  );
}
