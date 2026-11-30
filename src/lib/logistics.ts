/** Estado logístico por material / tienda y etapas finales del viaje. */

import type { PurchaseItem, PurchaseOrder, SeguimientoEstado, ViajeEstado } from '../types';

export type EstadoAnimable = SeguimientoEstado | ViajeEstado;

export const SEGUIMIENTO_OPCIONES: Array<{ value: SeguimientoEstado; label: string }> = [
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'en_camino', label: 'En camino a tienda' },
  { value: 'cargando', label: 'Cargando en tienda' },
  { value: 'cargado', label: 'Carga lista (Puertas cerradas)' },
];

export const SEGUIMIENTO_COLOR: Record<SeguimientoEstado, 'slate' | 'blue' | 'amber' | 'green'> = {
  pendiente: 'slate',
  en_camino: 'blue',
  cargando: 'amber',
  cargado: 'green',
  descargado: 'green',
};

export const VIAJE_OPCIONES: Array<{ value: ViajeEstado; label: string }> = [
  { value: 'comprando', label: 'Comprando en tiendas' },
  { value: 'en_retorno', label: 'En retorno al taller' },
  { value: 'descargando', label: 'Descargando en taller' },
  { value: 'finalizado', label: 'Pedido finalizado' },
];

/** Datos guardados antes de este bloque se interpretan de forma segura. */
export function estadoItem(item: PurchaseItem): SeguimientoEstado {
  if (item.seguimiento) return item.seguimiento;
  if (item.entregado) return 'descargado';
  return item.estado === 'comprado' ? 'cargado' : 'pendiente';
}

export function etiquetaEstado(estado: SeguimientoEstado): string {
  return SEGUIMIENTO_OPCIONES.find((o) => o.value === estado)?.label
    ?? (estado === 'descargado' ? 'Descargado en taller' : 'Pendiente');
}

export function siguienteEstado(estado: SeguimientoEstado): SeguimientoEstado | null {
  const orden: SeguimientoEstado[] = ['pendiente', 'en_camino', 'cargando', 'cargado'];
  const idx = orden.indexOf(estado);
  return idx >= 0 && idx < orden.length - 1 ? orden[idx + 1] : null;
}

export function nombreTienda(item: PurchaseItem): string {
  return item.tienda?.trim() || 'Sin tienda asignada';
}

export function resumenPedido(pedido: PurchaseOrder) {
  const estados = pedido.items.map(estadoItem);
  return {
    pendientes: estados.filter((e) => e === 'pendiente').length,
    enCamino: estados.filter((e) => e === 'en_camino').length,
    cargando: estados.filter((e) => e === 'cargando').length,
    cargados: estados.filter((e) => e === 'cargado' || e === 'descargado').length,
    tiendas: Array.from(new Set(pedido.items.map(nombreTienda))),
  };
}

/** Solo cuenta como listo para regresar cuando ningún material sigue en tienda. */
export function todoCargado(pedido: PurchaseOrder): boolean {
  return pedido.items.length > 0 && resumenPedido(pedido).cargados === pedido.items.length;
}

export function puedeRetornar(pedido: PurchaseOrder): boolean {
  return todoCargado(pedido) || pedido.retorno_manual === true;
}

/** Etapa que se muestra en Compras y en las tarjetas del Dashboard. */
export function estadoPedido(pedido: PurchaseOrder): SeguimientoEstado | 'en_retorno' | 'descargando' | 'finalizado' {
  if (pedido.estado === 'finalizado' || pedido.viaje_estado === 'finalizado') return 'finalizado';
  if (pedido.viaje_estado === 'descargando') return 'descargando';
  if (pedido.viaje_estado === 'en_retorno') return 'en_retorno';
  const estados = pedido.items.map(estadoItem);
  if (estados.some((e) => e === 'descargado')) return 'descargado';
  if (estados.some((e) => e === 'cargado')) return 'cargado';
  if (estados.some((e) => e === 'cargando')) return 'cargando';
  if (estados.some((e) => e === 'en_camino')) return 'en_camino';
  return 'pendiente';
}

export function etiquetaPedido(pedido: PurchaseOrder): string {
  const estado = estadoPedido(pedido);
  if (estado === 'en_retorno') return 'En retorno al taller';
  if (estado === 'descargando') return 'Descargando en taller';
  if (estado === 'finalizado') return 'Finalizado';
  const resumen = resumenPedido(pedido);
  if (resumen.cargados > 0 && resumen.pendientes > 0) return 'Carga parcial · faltan materiales';
  if (estado === 'descargado') return 'Descargado en taller';
  return etiquetaEstado(estado);
}

export function colorPedido(pedido: PurchaseOrder): 'slate' | 'blue' | 'amber' | 'green' {
  const estado = estadoPedido(pedido);
  if (estado === 'finalizado' || estado === 'descargado' || estado === 'cargado') return 'green';
  if (estado === 'en_retorno' || estado === 'en_camino') return 'blue';
  if (estado === 'descargando' || estado === 'cargando') return 'amber';
  return 'slate';
}

/** Mantiene el estado legacy coherente con el seguimiento detallado. */
export function sincronizarPedido(pedido: PurchaseOrder): void {
  if (pedido.viaje_estado === 'finalizado') {
    pedido.estado = 'finalizado';
    return;
  }
  if (pedido.viaje_estado === 'en_retorno' || pedido.viaje_estado === 'descargando') {
    pedido.estado = 'en_camino';
    return;
  }
  const avanzados = pedido.items.some((i) => estadoItem(i) !== 'pendiente');
  if (!avanzados) {
    pedido.estado = 'pendiente';
  } else if (todoCargado(pedido)) {
    pedido.estado = 'en_camino';
  } else {
    pedido.estado = 'parcial';
  }
}
