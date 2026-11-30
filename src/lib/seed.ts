import type {
  CashAdvance,
  Customer,
  Database,
  FeedPost,
  Material,
  PersonalItem,
  PurchaseOrder,
  Quote,
  Recipe,
  SaleOrder,
  Tool,
  User,
} from '../types';
import { daysFromNow, hoursAgo, nowISO } from './dates';

/** Datos de prueba realistas para que la aplicación sea útil desde el primer arranque. */
export function seedDatabase(): Database {
  const now = nowISO();

  const users: User[] = [
    { id: 'u_admin', nombre: 'Don Raúl — Dueño', email: 'admin@taller.pe', pin: '1234', rol: 'admin', etiqueta_color: '#b45309', tema_preferido: 'light', activo: true, created_at: hoursAgo(24 * 90) },
    { id: 'u_juan', nombre: 'Juan Quispe', email: 'juan@taller.pe', pin: '1111', rol: 'operario', etiqueta_color: '#0ea5e9', tema_preferido: 'light', activo: true, created_at: hoursAgo(24 * 80) },
    { id: 'u_carlos', nombre: 'Carlos Mendoza', email: 'carlos@taller.pe', pin: '2222', rol: 'operario', etiqueta_color: '#16a34a', tema_preferido: 'dark', activo: true, created_at: hoursAgo(24 * 78) },
    { id: 'u_luis', nombre: 'Luis Huamán', email: 'luis@taller.pe', pin: '3333', rol: 'operario', etiqueta_color: '#8b5cf6', tema_preferido: 'light', activo: true, created_at: hoursAgo(24 * 70) },
    { id: 'u_maria', nombre: 'María Flores', email: 'maria@taller.pe', pin: '4444', rol: 'operario', etiqueta_color: '#ec4899', tema_preferido: 'light', activo: true, created_at: hoursAgo(24 * 65) },
    { id: 'u_pedro', nombre: 'Pedro Rojas', email: 'pedro@taller.pe', pin: '5555', rol: 'operario', etiqueta_color: '#f97316', tema_preferido: 'dark', activo: true, created_at: hoursAgo(24 * 60) },
    { id: 'u_ana', nombre: 'Ana Castro', email: 'ana@taller.pe', pin: '6666', rol: 'operario', etiqueta_color: '#14b8a6', tema_preferido: 'light', activo: true, created_at: hoursAgo(24 * 50) },
    { id: 'u_kenny', nombre: 'Kenny Vargas', email: 'kenny@taller.pe', pin: '7777', rol: 'operario', etiqueta_color: '#eab308', tema_preferido: 'light', activo: true, created_at: hoursAgo(24 * 40) },
    { id: 'u_rosa', nombre: 'Rosa Salazar', email: 'rosa@taller.pe', pin: '8888', rol: 'operario', etiqueta_color: '#ef4444', tema_preferido: 'light', activo: true, created_at: hoursAgo(24 * 30) },
    { id: 'u_diego', nombre: 'Diego Torres', email: 'diego@taller.pe', pin: '9999', rol: 'operario', etiqueta_color: '#6366f1', tema_preferido: 'dark', activo: false, created_at: hoursAgo(24 * 20) },
  ];

  const materials: Material[] = [
    { id: 'm_melamina', nombre: 'Melamina blanca 18 mm', categoria: 'Tableros', unidad: 'plancha', owner_user_id: 'u_admin', costo_base: 89, precio_lista: 105, precio_minimo_piso: 92, updated_at: hoursAgo(5) },
    { id: 'm_mdf', nombre: 'MDF 15 mm', categoria: 'Tableros', unidad: 'plancha', owner_user_id: 'u_admin', costo_base: 72, precio_lista: 88, precio_minimo_piso: 76, updated_at: hoursAgo(28) },
    { id: 'm_triplay', nombre: 'Triplay 12 mm', categoria: 'Tableros', unidad: 'plancha', owner_user_id: 'u_admin', costo_base: 68, precio_lista: 82, precio_minimo_piso: 70, updated_at: hoursAgo(50) },
    { id: 'm_tornillos', nombre: 'Tornillos 1½"', categoria: 'Insumos', unidad: 'caja', owner_user_id: 'u_admin', costo_base: 18, precio_lista: 24, precio_minimo_piso: 19, updated_at: hoursAgo(10) },
    { id: 'm_cola', nombre: 'Cola de carpintero', categoria: 'Insumos', unidad: 'galón', owner_user_id: 'u_admin', costo_base: 32, precio_lista: 42, precio_minimo_piso: 34, updated_at: hoursAgo(12) },
    { id: 'm_barniz', nombre: 'Barniz mate', categoria: 'Insumos', unidad: 'galón', owner_user_id: 'u_admin', costo_base: 48, precio_lista: 62, precio_minimo_piso: 51, updated_at: hoursAgo(9) },
    { id: 'm_bisagras', nombre: 'Bisagras cangrejo', categoria: 'Herrajes', unidad: 'par', owner_user_id: 'u_admin', costo_base: 7, precio_lista: 11, precio_minimo_piso: 8, updated_at: hoursAgo(7) },
    { id: 'm_correderas', nombre: 'Correderas 30 cm', categoria: 'Herrajes', unidad: 'par', owner_user_id: 'u_admin', costo_base: 14, precio_lista: 20, precio_minimo_piso: 16, updated_at: hoursAgo(7) },
    { id: 'm_tapacanto', nombre: 'Tapacanto blanco', categoria: 'Insumos', unidad: 'rollo', owner_user_id: 'u_admin', costo_base: 22, precio_lista: 30, precio_minimo_piso: 24, updated_at: hoursAgo(15) },
    { id: 'm_pienotornillo', nombre: 'Tabla tornillo 15 mm x 4" x 10\'', categoria: 'Madera sólida', unidad: 'tabla', owner_user_id: 'u_admin', costo_base: 55, precio_lista: 68, precio_minimo_piso: 58, updated_at: hoursAgo(20), madera_forma: 'tabla', madera_espesor_mm: 15, madera_ancho_mm: 101.6, madera_largo_mm: 3048, precio_modalidad: 'pie_tablar' },
    { id: 'm_cuarton', nombre: 'Cuartón tornillo 4" x 8" x 10\'', categoria: 'Madera sólida', unidad: 'cuartón', owner_user_id: 'u_admin', costo_base: 900, precio_lista: 1050, precio_minimo_piso: 920, updated_at: hoursAgo(18), madera_forma: 'cuarton', madera_espesor_mm: 203.2, madera_ancho_mm: 101.6, madera_largo_mm: 3048, precio_modalidad: 'unidad' },
  ];

  const recipes: Recipe[] = [
    {
      id: 'r_mesa', nombre_modelo: 'Mesa Comedor Estándar 1.50 m', owner_user_id: 'u_admin',
      materiales_base: [
        { material_id: 'm_melamina', cantidad_por_unidad: 1 },
        { material_id: 'm_tornillos', cantidad_por_unidad: 0.25 },
        { material_id: 'm_cola', cantidad_por_unidad: 0.1 },
        { material_id: 'm_tapacanto', cantidad_por_unidad: 0.3 },
      ],
      precio_sugerido: 250, created_at: hoursAgo(24 * 30),
    },
    {
      id: 'r_silla', nombre_modelo: 'Silla Escandinava', owner_user_id: 'u_juan',
      materiales_base: [
        { material_id: 'm_mdf', cantidad_por_unidad: 0.35 },
        { material_id: 'm_tornillos', cantidad_por_unidad: 0.15 },
        { material_id: 'm_barniz', cantidad_por_unidad: 0.08 },
      ],
      precio_sugerido: 98, created_at: hoursAgo(24 * 20),
    },
    {
      id: 'r_estante', nombre_modelo: 'Estante 3 Niveles', owner_user_id: 'u_carlos',
      materiales_base: [
        { material_id: 'm_triplay', cantidad_por_unidad: 0.8 },
        { material_id: 'm_bisagras', cantidad_por_unidad: 1 },
        { material_id: 'm_tapacanto', cantidad_por_unidad: 0.4 },
      ],
      precio_sugerido: 165, created_at: hoursAgo(24 * 12),
    },
    {
      id: 'r_banco', nombre_modelo: 'Banco de madera tornillo', owner_user_id: 'u_admin',
      materiales_base: [
        { material_id: 'm_pienotornillo', cantidad_por_unidad: 2 },
        { material_id: 'm_tornillos', cantidad_por_unidad: 0.2 },
      ],
      precio_sugerido: 350, created_at: hoursAgo(24 * 6),
    },
  ];

  const quotes: Quote[] = [
    {
      id: 'q_1', cliente_id: 'c_pera', cliente_nombre: 'Señor Pérez', user_tag_id: 'u_juan', tipo: 'rapida',
      cantidad_unidades: 5, config_kerf: 3,
      piezas: [
        { id: 'pz1', largo_mm: 1500, ancho_mm: 750, cantidad: 1, tapacanto: true, veta: false },
        { id: 'pz2', largo_mm: 700, ancho_mm: 700, cantidad: 4, tapacanto: true, veta: false },
      ],
      costos: { materiales: 520, mano_obra: 200, total: 720 }, margen_pct: 35, precio_sugerido: 972,
      created_at: hoursAgo(30), notas: 'Cotización para 5 mesas comedor',
    },
    {
      id: 'q_2', user_tag_id: 'u_carlos', tipo: 'tablero', config_kerf: 3, cantidad_unidades: 1,
      piezas: [{ id: 'pz3', largo_mm: 1200, ancho_mm: 600, cantidad: 3, tapacanto: false, veta: true }],
      costos: { materiales: 180, mano_obra: 60, total: 240 }, margen_pct: 30, precio_sugerido: 312,
      created_at: hoursAgo(52),
    },
  ];

  const purchaseOrders: PurchaseOrder[] = [
    {
      id: 'po_1', solicitante_id: 'u_juan', comprador_id: 'u_admin', requesterId: 'u_juan',
      fecha_programada_compra: daysFromNow(0, 14, 0), estado: 'parcial', viaje_estado: 'comprando',
      origen_voz_texto: 'Pedir 5 planchas de melamina blanca de 18 milímetros y 2 cajas de tornillos',
      items: [
        { id: 'pi_1', nombre: 'Melamina blanca 18 mm', cantidad: 5, cantidad_comprada: 3, unidad: 'plancha', costo_unitario: 92, estado: 'comprado', seguimiento: 'cargado', tienda: 'Sodimac', cargado_en: hoursAgo(3), solicitado_por: 'u_juan', created_at: hoursAgo(26) },
        { id: 'pi_2', nombre: 'Tornillos 1½"', cantidad: 2, cantidad_comprada: 0, unidad: 'caja', costo_unitario: 21, estado: 'pendiente', seguimiento: 'en_camino', tienda: 'Sodimac', solicitado_por: 'u_juan', created_at: hoursAgo(26) },
      ],
      incidentes: [{
        id: 'inc_1', tipo: 'Subió de precio', nota: 'La melamina subió de S/ 89 a S/ 92 en Sodimac. Se compraron solo 3.',
        fecha_hora: hoursAgo(4), usuario_id: 'u_admin',
      }],
      boletas: [{ id: 'bol_1', url: '', monto: 276, fecha_hora: hoursAgo(3), usuario_id: 'u_admin' }],
      created_at: hoursAgo(26), updated_at: hoursAgo(3), notas: 'Materiales para las 5 mesas del señor Pérez',
    },
    {
      id: 'po_2', solicitante_id: 'u_carlos', comprador_id: 'u_luis', requesterId: 'u_carlos', buyerId: 'u_luis', buyerName: 'Luis Huamán', acceptedAt: hoursAgo(13),
      fecha_programada_compra: daysFromNow(1, 9, 30), estado: 'en_camino', viaje_estado: 'comprando',
      items: [
        { id: 'pi_3', nombre: 'Barniz mate', cantidad: 3, cantidad_comprada: 0, unidad: 'galón', costo_unitario: 50, estado: 'pendiente', seguimiento: 'en_camino', tienda: 'Promart', solicitado_por: 'u_carlos', created_at: hoursAgo(14) },
        { id: 'pi_4', nombre: 'Bisagras cangrejo', cantidad: 8, cantidad_comprada: 0, unidad: 'par', costo_unitario: 9, estado: 'pendiente', seguimiento: 'pendiente', tienda: 'Ferretería Central', solicitado_por: 'u_carlos', created_at: hoursAgo(14) },
      ],
      incidentes: [], boletas: [], created_at: hoursAgo(14), updated_at: hoursAgo(2),
    },
    {
      id: 'po_3', solicitante_id: 'u_maria', comprador_id: 'u_admin', requesterId: 'u_maria', buyerId: 'u_admin', buyerName: 'Don Raúl — Dueño', acceptedAt: hoursAgo(70),
      fecha_programada_compra: daysFromNow(-2, 10, 0), estado: 'finalizado', viaje_estado: 'finalizado',
      items: [{ id: 'pi_5', nombre: 'Correderas 30 cm', cantidad: 6, cantidad_comprada: 6, unidad: 'par', costo_unitario: 15, estado: 'comprado', seguimiento: 'descargado', entregado: true, entregado_en: hoursAgo(46), tienda: 'Sodimac', solicitado_por: 'u_maria', created_at: hoursAgo(72) }],
      incidentes: [], boletas: [{ id: 'bol_2', url: '', monto: 90, fecha_hora: hoursAgo(46), usuario_id: 'u_admin' }],
      created_at: hoursAgo(72), updated_at: hoursAgo(46),
    },
  ];

  const cashAdvances: CashAdvance[] = [
    { id: 'ca_1', user_id: 'u_admin', monto_entregado: 400, monto_gastado: 366, vuelto_pendiente: 34, estado_rendicion: 'medio_saldo', concepto: 'Compra melamina y tornillos', created_at: hoursAgo(26), historial: [
      { id: 'ch_1', fecha_hora: hoursAgo(26), descripcion: 'Entrega de caja chica', monto: 400, usuario_id: 'u_admin' },
      { id: 'ch_2', fecha_hora: hoursAgo(3), descripcion: 'Compra parcial en Sodimac', monto: -276, usuario_id: 'u_admin' },
      { id: 'ch_3', fecha_hora: hoursAgo(2), descripcion: 'Taxi al proveedor', monto: -90, usuario_id: 'u_admin' },
    ] },
    { id: 'ca_2', user_id: 'u_luis', monto_entregado: 250, monto_gastado: 250, vuelto_pendiente: 0, estado_rendicion: 'saldada', concepto: 'Barniz y herrajes', created_at: hoursAgo(48), historial: [
      { id: 'ch_4', fecha_hora: hoursAgo(48), descripcion: 'Entrega de caja chica', monto: 250, usuario_id: 'u_admin' },
      { id: 'ch_5', fecha_hora: hoursAgo(40), descripcion: 'Compra en Ferretería Central', monto: -250, usuario_id: 'u_luis' },
    ] },
  ];

  const tools: Tool[] = [
    { id: 't_1', nombre: 'Sierra circular Bosch', estado: 'obra', salida_info: { destino: 'Obra Miraflores — Casa Rojas', responsable: 'u_juan', fecha_hora: hoursAgo(20), fecha_prevista_retorno: daysFromNow(1, 18) }, fallas: [], created_at: hoursAgo(24 * 200), updated_at: hoursAgo(20) },
    { id: 't_2', nombre: 'Cepilladora eléctrica', estado: 'taller', fallas: [], created_at: hoursAgo(24 * 180), updated_at: hoursAgo(30) },
    { id: 't_3', nombre: 'Taladro percutor 13 mm', estado: 'externo', salida_info: { destino: 'Préstamo a Don Marcelo (vecino)', responsable: 'u_admin', fecha_hora: hoursAgo(50), fecha_prevista_retorno: daysFromNow(2, 17) }, fallas: [], created_at: hoursAgo(24 * 150), updated_at: hoursAgo(50) },
    { id: 't_4', nombre: 'Sierra de banda', estado: 'malograda', fallas: [{ id: 'tf_1', descripcion: 'Rodamiento superior hace ruido, revisar correa', fecha_hora: hoursAgo(8), usuario_id: 'u_carlos' }], created_at: hoursAgo(24 * 120), updated_at: hoursAgo(8) },
    { id: 't_5', nombre: 'Escuadra de acero 60 cm', estado: 'taller', fallas: [], created_at: hoursAgo(24 * 90), updated_at: hoursAgo(60) },
  ];

  const personal: PersonalItem[] = [
    { id: 'pinv_1', owner_user_id: 'u_juan', nombre_objeto: 'Galones de barniz', material_id_opcional: 'm_barniz', cantidad: 3, unidad: 'galón', ubicacion_guardado: 'Estante superior fondo', notas: 'Uno casi nuevo', created_at: hoursAgo(70), updated_at: hoursAgo(8) },
    { id: 'pinv_2', owner_user_id: 'u_juan', nombre_objeto: 'Cajas de tornillos', material_id_opcional: 'm_tornillos', cantidad: 2, unidad: 'caja', ubicacion_guardado: 'Caja roja debajo del banco 2', notas: 'Tornillos 1½"', created_at: hoursAgo(64), updated_at: hoursAgo(9) },
    { id: 'pinv_3', owner_user_id: 'u_carlos', nombre_objeto: 'Retazos de melamina', material_id_opcional: 'm_melamina', cantidad: 4, unidad: 'retazo', ubicacion_guardado: 'Al lado de la sierra de banda', notas: 'Medidas 60x40 aprox.', created_at: hoursAgo(50), updated_at: hoursAgo(12) },
    { id: 'pinv_4', owner_user_id: 'u_maria', nombre_objeto: 'Bisagras cangrejo', material_id_opcional: 'm_bisagras', cantidad: 6, unidad: 'par', ubicacion_guardado: 'Cajón izquierdo del banco 3', notas: '', created_at: hoursAgo(40), updated_at: hoursAgo(15) },
    { id: 'pinv_5', owner_user_id: 'u_luis', nombre_objeto: 'Plantillas de mesas', cantidad: 2, unidad: 'plantilla', ubicacion_guardado: 'Colgadas en la pared junto al compresor', notas: 'Una de 1.50 m y otra de 1.20 m', created_at: hoursAgo(30), updated_at: hoursAgo(18) },
  ];

  const feed: FeedPost[] = [
    { id: 'f_1', autor_id: 'u_admin', tipo: 'material', titulo: 'Llegó la madera tornillo', mensaje: 'Ya descargamos el camión en el patio. Por favor revisar la calidad antes de usar. Sello de fecha y hora: ' + now, comentarios: [
      { id: 'fc_1', autor_id: 'u_juan', mensaje: 'Listo, reviso las primeras 10 piezas', fecha_hora: hoursAgo(1) },
    ], created_at: hoursAgo(2) },
    { id: 'f_2', autor_id: 'u_carlos', tipo: 'alerta', titulo: 'Sierra de banda malograda', mensaje: 'Rodamiento superior con ruido fuerte. Ya reporté falla y pedí repuesto. No usar hasta nuevo aviso.', comentarios: [], created_at: hoursAgo(8) },
    { id: 'f_3', autor_id: 'u_maria', tipo: 'logro', titulo: 'Entregamos 10 sillas', mensaje: 'Terminamos el pedido de la señora Carmen antes de tiempo. ¡Buen trabajo equipo!', comentarios: [], created_at: hoursAgo(22) },
  ];

  const customers: Customer[] = [
    { id: 'c_pera', nombre: 'Señor Pérez', telefono: '987 654 321', direccion: 'Av. La Molina 123', deuda_total_acumulada: 250, es_habitual: true, created_at: hoursAgo(24 * 120) },
    { id: 'c_carmen', nombre: 'Señora Carmen', telefono: '944 120 883', direccion: 'Jr. Lima 456, Surco', deuda_total_acumulada: 0, es_habitual: true, created_at: hoursAgo(24 * 90) },
    { id: 'c_fernando', nombre: 'Fernando Rojas', telefono: '991 223 344', direccion: 'Calle Las Palmas 77', deuda_total_acumulada: 80, es_habitual: false, created_at: hoursAgo(24 * 40) },
    { id: 'c_inversiones', nombre: 'Inversiones Alto Belén', telefono: '01 456 7788', direccion: 'Av. Industrial km 5', deuda_total_acumulada: 420, es_habitual: true, created_at: hoursAgo(24 * 200) },
  ];

  const sales: SaleOrder[] = [
    {
      id: 's_1', customer_id: 'c_pera', es_compartida: true,
      items: [
        { id: 'si_1', descripcion: 'Mesa Comedor 1.50 m', cantidad: 3, costo_unit: 140, precio_unit: 250, precio_minimo_piso: 210, owner_user_tag_id: 'u_juan', subtotal_neto: 750, ganancia_neta: 330, deuda_proporcional_cliente: 150, estado_liquidacion: 'pendiente', monto_entregado_dueno: 0, saldo_adeudado_dueno: 330 },
        { id: 'si_2', descripcion: 'Mesa Comedor 1.50 m', cantidad: 2, costo_unit: 140, precio_unit: 250, precio_minimo_piso: 210, owner_user_tag_id: 'u_carlos', subtotal_neto: 500, ganancia_neta: 220, deuda_proporcional_cliente: 100, estado_liquidacion: 'pendiente', monto_entregado_dueno: 0, saldo_adeudado_dueno: 220 },
      ],
      descuento_global: 0, descuento_tipo: 'monto', total_final: 1250, pagado_cliente: 1000, deuda_cliente: 250,
      abonos_cliente: [{ id: 'ab_1', monto: 1000, metodo: 'Yape', fecha_hora: hoursAgo(28), usuario_id: 'u_admin' }],
      created_at: hoursAgo(30), notas: 'Venta compartida Juan (3) y Carlos (2)',
    },
    {
      id: 's_2', customer_id: 'c_carmen', es_compartida: false,
      items: [{ id: 'si_3', descripcion: 'Silla Escandinava', cantidad: 10, costo_unit: 45, precio_unit: 98, precio_minimo_piso: 80, owner_user_tag_id: 'u_maria', subtotal_neto: 980, ganancia_neta: 530, deuda_proporcional_cliente: 0, estado_liquidacion: 'saldada', monto_entregado_dueno: 530, saldo_adeudado_dueno: 0 }],
      descuento_global: 0, descuento_tipo: 'monto', total_final: 980, pagado_cliente: 980, deuda_cliente: 0,
      abonos_cliente: [{ id: 'ab_2', monto: 980, metodo: 'Efectivo', fecha_hora: hoursAgo(22), usuario_id: 'u_admin' }],
      created_at: hoursAgo(24),
    },
    {
      id: 's_3', customer_id: 'c_inversiones', es_compartida: true,
      items: [
        { id: 'si_4', descripcion: 'Estante 3 niveles', cantidad: 4, costo_unit: 95, precio_unit: 165, precio_minimo_piso: 140, owner_user_tag_id: 'u_luis', subtotal_neto: 660, ganancia_neta: 280, deuda_proporcional_cliente: 210, estado_liquidacion: 'medio_saldo', monto_entregado_dueno: 100, saldo_adeudado_dueno: 180 },
        { id: 'si_5', descripcion: 'Mesa Comedor 1.50 m', cantidad: 1, costo_unit: 140, precio_unit: 250, precio_minimo_piso: 210, owner_user_tag_id: 'u_juan', subtotal_neto: 250, ganancia_neta: 110, deuda_proporcional_cliente: 210, estado_liquidacion: 'pendiente', monto_entregado_dueno: 0, saldo_adeudado_dueno: 110 },
      ],
      descuento_global: 40, descuento_tipo: 'monto', total_final: 870, pagado_cliente: 450, deuda_cliente: 420,
      abonos_cliente: [{ id: 'ab_3', monto: 450, metodo: 'Transferencia', fecha_hora: hoursAgo(48), usuario_id: 'u_admin' }],
      created_at: hoursAgo(50), notas: 'Pedido para oficina, falta entrega de 2 estantes',
    },
    {
      id: 's_4', customer_id: 'c_fernando', es_compartida: false,
      items: [{ id: 'si_6', descripcion: 'Silla Escandinava', cantidad: 2, costo_unit: 45, precio_unit: 98, precio_minimo_piso: 80, owner_user_tag_id: 'u_ana', subtotal_neto: 196, ganancia_neta: 106, deuda_proporcional_cliente: 80, estado_liquidacion: 'pendiente', monto_entregado_dueno: 0, saldo_adeudado_dueno: 106 }],
      descuento_global: 16, descuento_tipo: 'monto', total_final: 180, pagado_cliente: 100, deuda_cliente: 80,
      abonos_cliente: [{ id: 'ab_4', monto: 100, metodo: 'Plin', fecha_hora: hoursAgo(10), usuario_id: 'u_ana' }],
      created_at: hoursAgo(12), origen_voz_texto: 'Vender 2 sillas al cliente Fernando, pagó 100 por Plin',
    },
  ];

  return {
    version: 1,
    users,
    materials_catalog: materials,
    product_recipes: recipes,
    quotes_calculations: quotes,
    purchase_orders: purchaseOrders,
    cash_advances: cashAdvances,
    tools_inventory: tools,
    personal_inventory: personal,
    workshop_feed: feed,
    customers,
    sales_orders: sales,
    system_backups: [{ id: 'bk_1', fecha_hora_exportacion: hoursAgo(24 * 7), tipo: 'JSON', usuario_admin_id: 'u_admin', total_registros: 42 }],
    notifications: [
      { id: 'n_1', usuario_id: 'u_admin', titulo: 'Pedido parcial', mensaje: 'Faltan 2 planchas de melamina y 2 cajas de tornillos (pedido del Juan).', tipo: 'compra', leida: false, created_at: hoursAgo(3) },
      { id: 'n_2', titulo: 'Sierra de banda malograda', mensaje: 'Carlos reportó una falla. Revisa el muro del taller.', tipo: 'alerta', leida: false, created_at: hoursAgo(8) },
      { id: 'n_3', usuario_id: 'u_carlos', titulo: 'Venta compartida', mensaje: 'Participaste en la venta del señor Pérez: S/ 220 de ganancia.', tipo: 'venta', leida: true, created_at: hoursAgo(28) },
      { id: 'n_4', titulo: 'Compra programada', mensaje: 'Luis va por barniz y bisagras mañana a las 09:30.', tipo: 'info', leida: false, created_at: hoursAgo(2) },
    ],
    updated_at: now,
  };
}
