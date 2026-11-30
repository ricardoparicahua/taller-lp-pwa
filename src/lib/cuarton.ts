/** Conversión "tablas sueltas vs. cuartón" con rip, resaw y kerf. */

import { formatNum } from './measures';
import type { Material } from '../types';

export interface DimensionesMadera {
  espesor_mm: number;
  ancho_mm: number;
  largo_mm: number;
}

export interface PlanCuartonInput {
  cantidad_tablas: number;
  tabla: DimensionesMadera;
  cuarton: DimensionesMadera;
  kerf_mm: number;
  precio_tabla: number;
  precio_cuarton: number;
  modalidad_tabla?: Material['precio_modalidad'];
  modalidad_cuarton?: Material['precio_modalidad'];
}

export interface PlanCuarton {
  posible: boolean;
  tablas_por_cuarton: number;
  rip: number;
  resaw: number;
  tramos_largo: number;
  cuartones: number;
  tablas_obtenidas: number;
  tablas_sobrantes: number;
  costo_tablas: number;
  costo_cuartones: number;
  ahorro: number;
  observacion: string;
  instrucciones: string;
}

/** Pie tablar comercial = 1" × 12" × 1' = 12 pulpadas cúbicas. */
export function pieTablarEquiv(d: DimensionesMadera): number {
  const pulgadasCubicas = (d.espesor_mm / 25.4) * (d.ancho_mm / 25.4) * (d.largo_mm / 304.8);
  return pulgadasCubicas / 12;
}

/** Precio efectivo según se cobre por unidad o por pie tablar. */
export function precioEfectivo(material: Material, dims: DimensionesMadera): number {
  const base = Number.isFinite(material.costo_base) ? Math.max(0, material.costo_base) : 0;
  return material.precio_modalidad === 'pie_tablar' ? base * pieTablarEquiv(dims) : base;
}

function dims(material: Material): DimensionesMadera | null {
  const { madera_espesor_mm: espesor_mm, madera_ancho_mm: ancho_mm, madera_largo_mm: largo_mm } = material;
  if (!espesor_mm || !ancho_mm || !largo_mm) return null;
  return { espesor_mm, ancho_mm, largo_mm };
}

/** Calcula cuántos cuartones cubren N tablas, descontando el kerf en rip y resaw. */
export function calcularPlanCuarton(entrada: PlanCuartonInput): PlanCuarton {
  const cantidad = Math.max(0, Math.ceil(entrada.cantidad_tablas));
  const k = Math.max(0, Number.isFinite(entrada.kerf_mm) ? entrada.kerf_mm : 0);
  const { tabla, cuarton } = entrada;

  const rip = tabla.ancho_mm + k > 0 ? Math.floor((cuarton.ancho_mm + k) / (tabla.ancho_mm + k)) : 0;
  const resaw = tabla.espesor_mm + k > 0 ? Math.floor((cuarton.espesor_mm + k) / (tabla.espesor_mm + k)) : 0;
  const tramos_largo = tabla.largo_mm > 0 ? Math.floor(cuarton.largo_mm / tabla.largo_mm) : 0;
  const tablas_por_cuarton = Math.max(0, rip * resaw * tramos_largo);
  const posible = cantidad > 0 && tablas_por_cuarton > 0;
  const cuartones = posible ? Math.ceil(cantidad / tablas_por_cuarton) : 0;
  const tablas_obtenidas = cuartones * tablas_por_cuarton;
  const tablas_sobrantes = Math.max(0, tablas_obtenidas - cantidad);

  const precioTabla = Math.max(0, Number.isFinite(entrada.precio_tabla) ? entrada.precio_tabla : 0);
  const precioCuarton = Math.max(0, Number.isFinite(entrada.precio_cuarton) ? entrada.precio_cuarton : 0);
  const costo_tablas = cantidad * (entrada.modalidad_tabla === 'pie_tablar' ? precioTabla * pieTablarEquiv(tabla) : precioTabla);
  const costo_cuartones = cuartones * (entrada.modalidad_cuarton === 'pie_tablar' ? precioCuarton * pieTablarEquiv(cuarton) : precioCuarton);
  const ahorro = Math.round((costo_tablas - costo_cuartones) * 100) / 100;

  const observacion = posible
    ? ahorro >= 0
      ? `Ahorras S/ ${formatNum(ahorro, 2)} comprando ${cuartones} ${cuartones === 1 ? 'cuartón' : 'cuartones'}.`
      : `Cuesta S/ ${formatNum(Math.abs(ahorro), 2)} más que comprar las tablas sueltas.`
    : 'El cuartón seleccionado no produce tablas con esas medidas (revisa espesor, ancho o largo).';

  const instrucciones = posible
    ? `${rip} ${rip === 1 ? 'lista' : 'listas'} a lo ancho (rip) × ${resaw} ${resaw === 1 ? 'tabla' : 'tablas'} a lo grueso (resaw) × ${tramos_largo} ${tramos_largo === 1 ? 'tramo' : 'tramos'} de largo. Kerf ${formatNum(k, 2)} mm. De ${cuartones} ${cuartones === 1 ? 'cuartón' : 'cuartones'} salen ${tablas_obtenidas} tablas de ${formatNum(tabla.espesor_mm, 2)} × ${formatNum(tabla.ancho_mm, 2)} × ${formatNum(tabla.largo_mm, 0)} mm; sobran ${tablas_sobrantes} ${tablas_sobrantes === 1 ? 'tabla' : 'tablas/listones'}.`
    : '';

  return {
    posible, tablas_por_cuarton, rip, resaw, tramos_largo, cuartones,
    tablas_obtenidas, tablas_sobrantes, costo_tablas, costo_cuartones, ahorro,
    observacion, instrucciones,
  };
}

/** Elige el cuartón del catálogo más barato que sirva para la tabla indicada. */
export function mejorCuarton(
  tablaMaterial: Material,
  cuartones: Material[],
  cantidadTablas: number,
  kerf_mm: number,
): { cuarton: Material; plan: PlanCuarton } | null {
  const dimsTabla = dims(tablaMaterial);
  if (!dimsTabla) return null;

  const opciones = cuartones
    .map((cuarton) => {
      const dimsCuarton = dims(cuarton);
      if (!dimsCuarton) return null;
      const plan = calcularPlanCuarton({
        cantidad_tablas: cantidadTablas,
        tabla: dimsTabla,
        cuarton: dimsCuarton,
        kerf_mm,
        precio_tabla: tablaMaterial.costo_base,
        precio_cuarton: cuarton.costo_base,
        modalidad_tabla: tablaMaterial.precio_modalidad,
        modalidad_cuarton: cuarton.precio_modalidad,
      });
      return plan.posible ? { cuarton, plan } : null;
    })
    .filter((x): x is { cuarton: Material; plan: PlanCuarton } => x !== null)
    .sort((a, b) => a.plan.costo_cuartones - b.plan.costo_cuartones);

  return opciones[0] ?? null;
}
