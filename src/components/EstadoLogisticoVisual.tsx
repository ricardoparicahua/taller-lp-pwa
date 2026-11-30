/** Iconos recortados de estados-grid.jpg con animación CSS por etapa. */

import type { EstadoAnimable } from '../lib/logistics';

const ARCHIVOS: Record<EstadoAnimable, string> = {
  comprando: 'estado-2-en-camino.png',
  pendiente: 'estado-1-pendiente.png',
  en_camino: 'estado-2-en-camino.png',
  cargando: 'estado-3-cargando.png',
  cargado: 'estado-4-carga-lista.png',
  en_retorno: 'estado-5-retorno.png',
  descargando: 'estado-6-descargando.png',
  descargado: 'estado-6-descargando.png',
  finalizado: 'estado-6-descargando.png',
};

export function EstadoLogisticoVisual({
  estado,
  size = 24,
  className = '',
}: {
  estado: EstadoAnimable;
  size?: number;
  className?: string;
}) {
  const conCheck = estado === 'descargado' || estado === 'finalizado';
  return (
    <span className={`estado-visual estado-${estado} ${className}`} aria-hidden="true">
      <img
        src={`/estados/${ARCHIVOS[estado]}`}
        alt=""
        className="estado-visual-img"
        style={{ height: size, width: Math.round(size * 1.3) }}
        draggable={false}
      />
      {conCheck && <span className="estado-visual-check">✓</span>}
    </span>
  );
}
