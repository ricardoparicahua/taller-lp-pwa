import type { Database, SaleItem, SaleOrder, User } from '../types';

export function getUser(db: Database, id?: string): User | undefined {
  return db.users.find((u) => u.id === id);
}

export function userName(db: Database, id?: string): string {
  return getUser(db, id)?.nombre ?? 'Equipo';
}

export function ventasVisibles(db: Database, usuario: User | null): SaleOrder[] {
  if (!usuario) return [];
  if (usuario.rol === 'admin') return db.sales_orders;
  return db.sales_orders.filter((s) => s.items.some((i) => i.owner_user_tag_id === usuario.id));
}

export interface DeudaResumen {
  customer_id: string;
  cliente: string;
  total: number;
  detalle: string[];
}

export function deudasPorUsuario(db: Database, usuario: User | null, filtroUserId?: string): DeudaResumen[] {
  const mapa = new Map<string, DeudaResumen>();
  for (const s of db.sales_orders) {
    if (s.deuda_cliente <= 0) continue;
    const fecha = new Date(s.created_at);
    const dias = (Date.now() - fecha.getTime()) / 86_400_000;
    for (const item of s.items) {
      const esVisible = usuario?.rol === 'admin' || item.owner_user_tag_id === usuario?.id;
      const cumpleFiltro = !filtroUserId || item.owner_user_tag_id === filtroUserId;
      if (!esVisible || !cumpleFiltro || item.deuda_proporcional_cliente <= 0) continue;
      const cliente = db.customers.find((c) => c.id === s.customer_id)?.nombre ?? 'Cliente';
      const actual = mapa.get(s.customer_id) ?? { customer_id: s.customer_id, cliente, total: 0, detalle: [] };
      actual.total += item.deuda_proporcional_cliente;
      actual.detalle.push(`${item.descripcion} · ${userName(db, item.owner_user_tag_id)} · ${dias > 30 ? 'vencida' : 'al día'}`);
      mapa.set(s.customer_id, actual);
    }
  }
  return [...mapa.values()].sort((a, b) => b.total - a.total);
}

export interface Rentabilidad {
  ganancia: number;
  ventas: number;
  costo: number;
  unidades: number;
  porcentaje: number;
}

export function rentabilidad(db: Database, usuario: User | null, dias: number, filtroUserId?: string): Rentabilidad {
  const limite = Date.now() - dias * 86_400_000;
  let ganancia = 0;
  let ventas = 0;
  let costo = 0;
  let unidades = 0;
  for (const s of db.sales_orders) {
    if (new Date(s.created_at).getTime() < limite) continue;
    for (const item of s.items) {
      const visible = usuario?.rol === 'admin' || item.owner_user_tag_id === usuario?.id;
      const cumple = !filtroUserId || item.owner_user_tag_id === filtroUserId;
      if (!visible || !cumple) continue;
      ganancia += item.ganancia_neta;
      ventas += item.subtotal_neto;
      costo += item.costo_unit * item.cantidad;
      unidades += item.cantidad;
    }
  }
  return { ganancia, ventas, costo, unidades, porcentaje: ventas ? (ganancia / ventas) * 100 : 0 };
}

export interface LineaMueble {
  descripcion: string;
  cantidad: number;
  venta: number;
  costo: number;
  ganancia: number;
  porcentaje: number;
}

export function rentabilidadPorMueble(db: Database, usuario: User | null, filtroUserId?: string): LineaMueble[] {
  const mapa = new Map<string, LineaMueble>();
  for (const s of db.sales_orders) {
    for (const item of s.items) {
      const visible = usuario?.rol === 'admin' || item.owner_user_tag_id === usuario?.id;
      const cumple = !filtroUserId || item.owner_user_tag_id === filtroUserId;
      if (!visible || !cumple) continue;
      const actual = mapa.get(item.descripcion) ?? { descripcion: item.descripcion, cantidad: 0, venta: 0, costo: 0, ganancia: 0, porcentaje: 0 };
      actual.cantidad += item.cantidad;
      actual.venta += item.subtotal_neto;
      actual.costo += item.costo_unit * item.cantidad;
      actual.ganancia += item.ganancia_neta;
      mapa.set(item.descripcion, actual);
    }
  }
  return [...mapa.values()]
    .map((l) => ({ ...l, porcentaje: l.venta ? (l.ganancia / l.venta) * 100 : 0 }))
    .sort((a, b) => b.cantidad - a.cantidad);
}

export function liquidacionesPendientes(db: Database, usuario: User | null, filtroUserId?: string): Array<{ item: SaleItem; venta: SaleOrder }> {
  const salida: Array<{ item: SaleItem; venta: SaleOrder }> = [];
  for (const s of db.sales_orders) {
    for (const item of s.items) {
      const visible = usuario?.rol === 'admin' || item.owner_user_tag_id === usuario?.id;
      const cumple = !filtroUserId || item.owner_user_tag_id === filtroUserId;
      if (visible && cumple && item.saldo_adeudado_dueno > 0) salida.push({ item, venta: s });
    }
  }
  return salida;
}
