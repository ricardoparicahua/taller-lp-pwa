/** Cálculos de aserrado y costos por pie tablar. */

export interface LumberInput {
  precio_pie_tablar: number;
  d_total_pulgadas: number;
  e_tabla_mm: number;
  kerf_mm: number;
  largo_pies: number;
  ancho_pulgadas: number;
  espesor_pulgadas: number;
}

export interface LumberResult {
  piezas: number;
  desperdicio_mm: number;
  costo_por_pieza: number;
  formula: string;
  total_piezas: number;
}

export const PRESETS_TABLA: Array<{ label: string; mm: number; pulgadas: number }> = [
  { label: '1"', mm: 25.4, pulgadas: 1 },
  { label: '3/4"', mm: 19.05, pulgadas: 0.75 },
  { label: '1/2"', mm: 12.7, pulgadas: 0.5 },
  { label: '15 mm', mm: 15, pulgadas: 0.5906 },
  { label: '21 mm', mm: 21, pulgadas: 0.8268 },
];

const MM_PER_INCH = 25.4;

function toFinite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Calcula piezas obtenibles por aserrado.
 * Fórmula SRS: N_piezas = floor((D_total + Kerf) / (E_tabla + Kerf)).
 * D_total se convierte de pulgadas a mm; E_tabla ya está en mm.
 */
export function calcularAserrado(input: LumberInput): LumberResult {
  const precioPieTablar = Math.max(0, toFinite(input.precio_pie_tablar));
  const dTotalPulgadas = Math.max(0, toFinite(input.d_total_pulgadas));
  const eTablaMm = Math.max(0, toFinite(input.e_tabla_mm));
  const kerfMm = Math.max(0, toFinite(input.kerf_mm));
  const largoPies = Math.max(0, toFinite(input.largo_pies));
  const anchoPulgadas = Math.max(0, toFinite(input.ancho_pulgadas));
  const espesorPulgadas = Math.max(0, toFinite(input.espesor_pulgadas));

  const dTotalMm = dTotalPulgadas * MM_PER_INCH;
  const denom = eTablaMm + kerfMm;
  const piezas = denom > 0 ? Math.floor((dTotalMm + kerfMm) / denom) : 0;

  // Desperdicio según especificación: D_total_mm - (piezas*(E_tabla+kerf)-kerf)
  const desperdicioRaw = piezas > 0 ? dTotalMm - (piezas * (eTablaMm + kerfMm) - kerfMm) : dTotalMm;
  const desperdicioMm = round(Math.max(0, desperdicioRaw), 3);

  const costoPorPieza = round(precioPieTablar / Math.max(piezas, 1), 2);

  // Se considera 1 tabla por cálculo; si se requiere escalar por largo, el total replica piezas.
  const numeroTablas = largoPies > 0 ? 1 : 1;
  const totalPiezas = Math.max(0, piezas * numeroTablas);

  const formula =
    `N_piezas = floor((D_total_mm + Kerf_mm) / (E_tabla_mm + Kerf_mm)) = ` +
    `floor(((${round(dTotalPulgadas, 4)} in * 25.4) + ${round(kerfMm, 4)}) / (${round(eTablaMm, 4)} + ${round(kerfMm, 4)})) = ` +
    `floor((${round(dTotalMm, 4)} + ${round(kerfMm, 4)}) / ${round(denom, 4)}) = ${piezas}. ` +
    `Tablero ref: ${round(largoPies, 4)} ft x ${round(anchoPulgadas, 4)} in x ${round(espesorPulgadas, 4)} in.`;

  return {
    piezas,
    desperdicio_mm: desperdicioMm,
    costo_por_pieza: costoPorPieza,
    formula,
    total_piezas: totalPiezas,
  };
}

export interface ConsejoCorte {
  estado: 'mejora' | 'aprovechamiento' | 'optimo' | 'sin_datos';
  titulo: string;
  mensaje: string;
  grosor_actual_mm: number;
  grosor_sugerido_mm: number;
  piezas_actuales: number;
  piezas_sugeridas: number;
  sobrante_actual_mm: number;
  sobrante_sugerido_mm: number;
}

/**
 * Consejero inteligente: prueba grosores ligeramente distintos (±4 mm, pasos de
 * 0.5 mm) y recomienda el que da una pieza completa más o reduce la merma.
 */
export function consejeroCorte(dTotalMm: number, eTablaMm: number, kerfMm: number): ConsejoCorte {
  const d = Math.max(0, toFinite(dTotalMm));
  const e = Math.max(0, toFinite(eTablaMm));
  const k = Math.max(0, toFinite(kerfMm));
  const baseInput = {
    precio_pie_tablar: 0,
    d_total_pulgadas: d / MM_PER_INCH,
    kerf_mm: k,
    largo_pies: 0,
    ancho_pulgadas: 0,
    espesor_pulgadas: 0,
  };
  const base = calcularAserrado({ ...baseInput, e_tabla_mm: e });
  const comun = {
    grosor_actual_mm: round(e, 3),
    piezas_actuales: base.piezas,
    sobrante_actual_mm: base.desperdicio_mm,
  };

  if (d <= 0 || e <= 0) {
    return {
      ...comun,
      estado: 'sin_datos',
      titulo: 'Ingresa las medidas del cuartón',
      mensaje: 'Coloca el largo total y el grosor deseado para recibir una recomendación de corte.',
      grosor_sugerido_mm: e,
      piezas_sugeridas: base.piezas,
      sobrante_sugerido_mm: base.desperdicio_mm,
    };
  }

  const candidatos: Array<{ grosor: number; piezas: number; sobrante: number }> = [];
  for (let delta = -4; delta <= 2; delta += 0.5) {
    if (delta === 0) continue;
    const grosor = round(e + delta, 3);
    if (grosor <= 0.5) continue;
    const r = calcularAserrado({ ...baseInput, e_tabla_mm: grosor });
    candidatos.push({ grosor, piezas: r.piezas, sobrante: r.desperdicio_mm });
  }

  const mejor = candidatos
    .filter((c) => c.piezas > base.piezas || c.sobrante < base.desperdicio_mm - 0.05)
    .sort((a, b) => b.piezas - a.piezas || a.sobrante - b.sobrante || Math.abs(a.grosor - e) - Math.abs(b.grosor - e))[0];

  if (!mejor) {
    return {
      ...comun,
      estado: 'optimo',
      titulo: 'Este corte ya está optimizado',
      mensaje: `Con ${round(e, 2)} mm salen ${base.piezas} tablas y quedan ${base.desperdicio_mm} mm de merma. Ajustar el grosor no mejora el resultado.`,
      grosor_sugerido_mm: e,
      piezas_sugeridas: base.piezas,
      sobrante_sugerido_mm: base.desperdicio_mm,
    };
  }

  if (mejor.piezas > base.piezas) {
    const ganancia = mejor.piezas - base.piezas;
    return {
      ...comun,
      estado: 'mejora',
      titulo: `+${ganancia} ${ganancia === 1 ? 'tabla completa' : 'tablas completas'}`,
      mensaje: `Ajustando el grosor de ${round(e, 2)} mm a ${mejor.grosor} mm obtienes ${mejor.piezas} tablas en lugar de ${base.piezas}. Quedan ${mejor.sobrante} mm de merma (antes ${base.desperdicio_mm} mm).`,
      grosor_sugerido_mm: mejor.grosor,
      piezas_sugeridas: mejor.piezas,
      sobrante_sugerido_mm: mejor.sobrante,
    };
  }

  return {
    ...comun,
    estado: 'aprovechamiento',
    titulo: 'Aprovecha el sobrante',
    mensaje: `Con ${mejor.grosor} mm reduces la merma de ${base.desperdicio_mm} mm a ${mejor.sobrante} mm: en lugar de desperdicio queda un listón aprovechable. Las ${base.piezas} tablas se mantienen.`,
    grosor_sugerido_mm: mejor.grosor,
    piezas_sugeridas: mejor.piezas,
    sobrante_sugerido_mm: mejor.sobrante,
  };
}
