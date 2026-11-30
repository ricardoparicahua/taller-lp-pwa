export type Role = 'admin' | 'operario';
export type Theme = 'light' | 'dark';

export interface User {
  id: string;
  nombre: string;
  email: string;
  pin: string;
  rol: Role;
  etiqueta_color: string;
  tema_preferido: Theme;
  activo: boolean;
  created_at: string;
}

export interface Material {
  id: string;
  nombre: string;
  categoria: string;
  unidad: string;
  owner_user_id: string;
  costo_base: number;
  precio_lista: number;
  precio_minimo_piso: number;
  updated_at: string;
  /** Madera sólida: presentación comercial y medidas estándar en milímetros. */
  madera_forma?: 'tabla' | 'cuarton';
  madera_espesor_mm?: number;
  madera_ancho_mm?: number;
  madera_largo_mm?: number;
  /** Indica si costo_base es por pieza o por pie tablar (pie board-foot). */
  precio_modalidad?: 'unidad' | 'pie_tablar';
}

export interface RecipeMaterial {
  material_id: string;
  cantidad_por_unidad: number;
}

export interface Recipe {
  id: string;
  nombre_modelo: string;
  owner_user_id: string;
  materiales_base: RecipeMaterial[];
  precio_sugerido: number;
  imagen_url?: string;
  created_at: string;
}

export interface QuotePiece {
  id: string;
  largo_mm: number;
  ancho_mm: number;
  cantidad: number;
  tapacanto: boolean;
  veta: boolean;
}

export interface Quote {
  id: string;
  cliente_id?: string;
  cliente_nombre?: string;
  user_tag_id: string;
  tipo: 'rapida' | 'tablero' | 'solida';
  cantidad_unidades: number;
  piezas: QuotePiece[];
  config_kerf: number;
  costos: { materiales: number; mano_obra: number; total: number };
  margen_pct: number;
  precio_sugerido: number;
  created_at: string;
  notas?: string;
}

export type PurchaseItemEstado = 'pendiente' | 'comprado';

export interface PurchaseItem {
  id: string;
  nombre: string;
  cantidad: number;
  cantidad_comprada: number;
  unidad: string;
  costo_unitario: number;
  estado: PurchaseItemEstado;
  solicitado_por: string;
  created_at: string;
  /** Instrucciones de rip/resaw cuando el ítem se compra como cuartón. */
  instrucciones?: string;
}

export interface PurchaseIncident {
  id: string;
  tipo: 'Subió de precio' | 'Bajó de precio' | 'Sin stock / Cambio de marca' | 'Otro';
  nota: string;
  foto_url?: string;
  fecha_hora: string;
  usuario_id: string;
}

export interface Boleta {
  id: string;
  url: string;
  monto: number;
  fecha_hora: string;
  usuario_id: string;
}

export type PurchaseEstado = 'pendiente' | 'en_camino' | 'finalizado' | 'parcial';

export interface PurchaseOrder {
  id: string;
  solicitante_id: string;
  comprador_id: string;
  fecha_programada_compra: string;
  estado: PurchaseEstado;
  origen_voz_texto?: string;
  items: PurchaseItem[];
  incidentes: PurchaseIncident[];
  boletas: Boleta[];
  created_at: string;
  updated_at: string;
  notas?: string;
}

export interface CashHistoryEntry {
  id: string;
  fecha_hora: string;
  descripcion: string;
  monto: number;
  usuario_id: string;
}

export interface CashAdvance {
  id: string;
  user_id: string;
  monto_entregado: number;
  monto_gastado: number;
  vuelto_pendiente: number;
  estado_rendicion: 'saldada' | 'medio_saldo';
  created_at: string;
  historial: CashHistoryEntry[];
  concepto?: string;
}

export type ToolEstado = 'taller' | 'obra' | 'externo' | 'malograda';

export interface ToolFailure {
  id: string;
  descripcion: string;
  fecha_hora: string;
  usuario_id: string;
  orden_repuesto_id?: string;
}

export interface Tool {
  id: string;
  nombre: string;
  foto_url?: string;
  estado: ToolEstado;
  salida_info?: {
    destino: string;
    responsable: string;
    fecha_hora: string;
    fecha_prevista_retorno?: string;
  };
  fallas: ToolFailure[];
  updated_at: string;
  created_at: string;
}

export interface PersonalItem {
  id: string;
  owner_user_id: string;
  material_id_opcional?: string;
  nombre_objeto: string;
  cantidad: number;
  unidad: string;
  ubicacion_guardado: string;
  notas: string;
  foto_url?: string;
  created_at: string;
  updated_at: string;
}

export interface FeedComment {
  id: string;
  autor_id: string;
  mensaje: string;
  fecha_hora: string;
}

export interface FeedPost {
  id: string;
  autor_id: string;
  tipo: 'aviso' | 'material' | 'alerta' | 'logro' | 'general';
  titulo: string;
  mensaje: string;
  foto_url?: string;
  comentarios: FeedComment[];
  created_at: string;
}

export interface Customer {
  id: string;
  nombre: string;
  telefono: string;
  direccion: string;
  deuda_total_acumulada: number;
  es_habitual: boolean;
  created_at: string;
}

export interface Abono {
  id: string;
  monto: number;
  metodo: 'Efectivo' | 'Yape' | 'Plin' | 'Transferencia';
  fecha_hora: string;
  usuario_id: string;
}

export type LiquidacionEstado = 'pendiente' | 'medio_saldo' | 'saldada';

export interface SaleItem {
  id: string;
  descripcion: string;
  cantidad: number;
  costo_unit: number;
  precio_unit: number;
  precio_minimo_piso: number;
  owner_user_tag_id: string;
  subtotal_neto: number;
  ganancia_neta: number;
  deuda_proporcional_cliente: number;
  estado_liquidacion: LiquidacionEstado;
  monto_entregado_dueno: number;
  saldo_adeudado_dueno: number;
}

export interface SaleOrder {
  id: string;
  customer_id: string;
  es_compartida: boolean;
  items: SaleItem[];
  descuento_global: number;
  descuento_tipo: 'monto' | 'porcentaje';
  total_final: number;
  pagado_cliente: number;
  deuda_cliente: number;
  abonos_cliente: Abono[];
  created_at: string;
  notas?: string;
  origen_voz_texto?: string;
}

export interface BackupLog {
  id: string;
  fecha_hora_exportacion: string;
  tipo: 'JSON' | 'XLSX' | 'ZIP';
  usuario_admin_id: string;
  total_registros: number;
}

export interface AppNotification {
  id: string;
  usuario_id?: string;
  titulo: string;
  mensaje: string;
  tipo: 'info' | 'alerta' | 'venta' | 'compra';
  leida: boolean;
  created_at: string;
}

export interface Database {
  version: number;
  users: User[];
  materials_catalog: Material[];
  product_recipes: Recipe[];
  quotes_calculations: Quote[];
  purchase_orders: PurchaseOrder[];
  cash_advances: CashAdvance[];
  tools_inventory: Tool[];
  personal_inventory: PersonalItem[];
  workshop_feed: FeedPost[];
  customers: Customer[];
  sales_orders: SaleOrder[];
  system_backups: BackupLog[];
  notifications: AppNotification[];
  updated_at: string;
}
