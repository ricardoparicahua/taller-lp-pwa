import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import type { Database, User } from '../types';

type Fila = Record<string, string | number | boolean | null | undefined>;

interface DatosDataUrl {
  mime: string;
  datos: string;
  esBase64: boolean;
}

function pad2(valor: number): string {
  return valor < 10 ? `0${valor}` : String(valor);
}

/** Formato legible: dd/MM/yyyy - hh:mm a (a.m. / p.m.). */
function fmt(valor?: string | null): string {
  if (!valor) return '';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return valor;

  const dia = pad2(fecha.getDate());
  const mes = pad2(fecha.getMonth() + 1);
  const anio = fecha.getFullYear();
  const horas24 = fecha.getHours();
  const horas12 = horas24 % 12 || 12;
  const minutos = pad2(fecha.getMinutes());
  const meridiano = horas24 < 12 ? 'a.m.' : 'p.m.';

  return `${dia}/${mes}/${anio} - ${pad2(horas12)}:${minutos} ${meridiano}`;
}

function marcaArchivo(iso: string, incluirHora = true): string {
  const fecha = new Date(iso);
  const base = `${fecha.getFullYear()}-${pad2(fecha.getMonth() + 1)}-${pad2(fecha.getDate())}`;
  return incluirHora ? `${base}-${pad2(fecha.getHours())}${pad2(fecha.getMinutes())}` : base;
}

function texto(valor: unknown): string {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'string') return valor;
  if (typeof valor === 'number' || typeof valor === 'boolean') return String(valor);
  try {
    return JSON.stringify(valor);
  } catch {
    return String(valor);
  }
}

function lista(valores: readonly unknown[]): string {
  return valores.map(texto).filter(Boolean).join(' | ');
}

function nombreUsuario(db: Database, id?: string | null): string {
  if (!id) return '';
  const usuario = db.users.find((u) => u.id === id || u.etiqueta_color === id);
  return usuario ? usuario.nombre || usuario.email || usuario.id : id;
}

function nombreMaterial(db: Database, id?: string | null): string {
  if (!id) return '';
  const material = db.materials_catalog.find((m) => m.id === id);
  return material ? material.nombre : id;
}

function crearRespaldo(db: Database, exportadoPor: string, fechaIso: string) {
  return {
    metadata: {
      exportado_por: exportadoPor,
      fecha_hora: fechaIso,
      version: db.version,
    },
    datos: db,
  };
}

function crearHoja(filas: Fila[], columnas: string[]): XLSX.WorkSheet {
  if (filas.length > 0) return XLSX.utils.json_to_sheet(filas);

  const hoja = XLSX.utils.json_to_sheet([], { header: columnas });
  columnas.forEach((columna, indice) => {
    hoja[XLSX.utils.encode_cell({ r: 0, c: indice })] = { t: 's', v: columna };
  });
  hoja['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: 0, c: Math.max(columnas.length - 1, 0) },
  });
  return hoja;
}

export function descargarBlob(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportJson(db: Database, usuario: User): Promise<void> {
  const fechaIso = new Date().toISOString();
  const exportadoPor = usuario.nombre || usuario.email || usuario.id;
  const contenido = JSON.stringify(crearRespaldo(db, exportadoPor, fechaIso), null, 2);
  const blob = new Blob([contenido], { type: 'application/json;charset=utf-8' });
  descargarBlob(blob, `respaldo-carpinteria-${marcaArchivo(fechaIso)}.json`);
}

export async function exportXlsx(db: Database): Promise<void> {
  const fechaIso = new Date().toISOString();
  const libro = XLSX.utils.book_new();

  const columnasVentas = [
    'ID Venta', 'ID Cliente', 'Cliente', 'Fecha', 'ID Item', 'Descripción', 'Cantidad',
    'Costo Unit.', 'Precio Unit.', 'Piso', 'Subtotal Neto', 'Ganancia Neta',
    'Deuda Item', 'Estado Liquidación', 'Monto Entregado', 'Saldo Adeudado',
    'Dueño Tag', 'Total Venta', 'Pagado Cliente', 'Deuda Venta', 'Notas',
  ];
  const filasVentas: Fila[] = db.sales_orders.flatMap((venta) => {
    const base: Fila = {
      'ID Venta': venta.id,
      'ID Cliente': venta.customer_id,
      Cliente: db.customers.find((c) => c.id === venta.customer_id)?.nombre ?? '',
      Fecha: fmt(venta.created_at),
      'Total Venta': venta.total_final,
      'Pagado Cliente': venta.pagado_cliente,
      'Deuda Venta': venta.deuda_cliente,
      Notas: venta.notas ?? '',
    };
    if (venta.items.length === 0) return [base];

    return venta.items.map((item) => ({
      ...base,
      'ID Item': item.id,
      Descripción: item.descripcion,
      Cantidad: item.cantidad,
      'Costo Unit.': item.costo_unit,
      'Precio Unit.': item.precio_unit,
      Piso: item.precio_minimo_piso,
      'Subtotal Neto': item.subtotal_neto,
      'Ganancia Neta': item.ganancia_neta,
      'Deuda Item': item.deuda_proporcional_cliente,
      'Estado Liquidación': item.estado_liquidacion,
      'Monto Entregado': item.monto_entregado_dueno,
      'Saldo Adeudado': item.saldo_adeudado_dueno,
      'Dueño Tag': nombreUsuario(db, item.owner_user_tag_id),
    }));
  });

  const columnasDeudas = [
    'ID Cliente', 'Cliente', 'Teléfono', 'Dirección', 'Deuda Acumulada', 'Habitual',
    'ID Venta', 'Fecha Venta', 'Deuda Venta', 'Abonos', 'Notas Venta',
  ];
  const filasDeudas: Fila[] = db.customers.flatMap((cliente) => {
    const base: Fila = {
      'ID Cliente': cliente.id,
      Cliente: cliente.nombre,
      Teléfono: cliente.telefono,
      Dirección: cliente.direccion,
      'Deuda Acumulada': cliente.deuda_total_acumulada,
      Habitual: cliente.es_habitual ? 'Sí' : 'No',
    };
    const ventas = db.sales_orders.filter((v) => v.customer_id === cliente.id);
    if (ventas.length === 0) return [base];

    return ventas.map((venta) => ({
      ...base,
      'ID Venta': venta.id,
      'Fecha Venta': fmt(venta.created_at),
      'Deuda Venta': venta.deuda_cliente,
      Abonos: lista(venta.abonos_cliente.map((abono) => `${fmt(abono.fecha_hora)} ${abono.metodo} ${abono.monto}`)),
      'Notas Venta': venta.notas ?? '',
    }));
  });

  const columnasLiquidacion = [
    'ID Usuario', 'Usuario', 'Tipo Registro', 'ID Venta', 'ID Item', 'Descripción',
    'Fecha', 'Estado', 'Monto Entregado', 'Saldo Adeudado', 'Ganancia Neta',
    'Monto Gastado', 'Vuelto Pendiente', 'Concepto',
  ];
  const filasLiquidacion: Fila[] = [];
  db.sales_orders.forEach((venta) => {
    venta.items.forEach((item) => {
      filasLiquidacion.push({
        'ID Usuario': item.owner_user_tag_id,
        Usuario: nombreUsuario(db, item.owner_user_tag_id),
        'Tipo Registro': 'Liquidación Venta',
        'ID Venta': venta.id,
        'ID Item': item.id,
        Descripción: item.descripcion,
        Fecha: fmt(venta.created_at),
        Estado: item.estado_liquidacion,
        'Monto Entregado': item.monto_entregado_dueno,
        'Saldo Adeudado': item.saldo_adeudado_dueno,
        'Ganancia Neta': item.ganancia_neta,
      });
    });
  });
  db.cash_advances.forEach((anticipo) => {
    filasLiquidacion.push({
      'ID Usuario': anticipo.user_id,
      Usuario: nombreUsuario(db, anticipo.user_id),
      'Tipo Registro': 'Anticipo',
      Fecha: fmt(anticipo.created_at),
      Estado: anticipo.estado_rendicion,
      'Monto Entregado': anticipo.monto_entregado,
      'Monto Gastado': anticipo.monto_gastado,
      'Vuelto Pendiente': anticipo.vuelto_pendiente,
      Concepto: anticipo.concepto ?? '',
    });
    anticipo.historial.forEach((entrada) => {
      filasLiquidacion.push({
        'ID Usuario': anticipo.user_id,
        Usuario: nombreUsuario(db, anticipo.user_id),
        'Tipo Registro': 'Historial Anticipo',
        'ID Item': entrada.id,
        Descripción: entrada.descripcion,
        Fecha: fmt(entrada.fecha_hora),
        'Monto Gastado': entrada.monto,
      });
    });
  });

  const columnasCompras = [
    'ID Orden', 'Solicitante', 'Comprador', 'Fecha Programada', 'Creado', 'Actualizado',
    'Fecha Registro', 'Estado', 'Tipo Registro', 'ID Registro', 'Detalle', 'Cantidad', 'Unidad',
    'Costo Unitario', 'Subtotal', 'Notas', 'Incidente', 'Foto Incidente',
    'Boleta', 'Monto Boleta', 'Usuario',
  ];
  const filasCompras: Fila[] = [];
  db.purchase_orders.forEach((orden) => {
    const base: Fila = {
      'ID Orden': orden.id,
      Solicitante: nombreUsuario(db, orden.solicitante_id),
      Comprador: nombreUsuario(db, orden.comprador_id),
      'Fecha Programada': fmt(orden.fecha_programada_compra),
      Creado: fmt(orden.created_at),
      Actualizado: fmt(orden.updated_at),
      Estado: orden.estado,
      Notas: orden.notas ?? '',
    };
    if (orden.items.length === 0) filasCompras.push({ ...base, 'Tipo Registro': 'Orden' });
    orden.items.forEach((item) => {
      filasCompras.push({
        ...base,
        'Tipo Registro': 'Item',
        'ID Registro': item.id,
        Detalle: item.nombre,
        Cantidad: item.cantidad,
        Unidad: item.unidad,
        'Costo Unitario': item.costo_unitario,
        Subtotal: item.cantidad * item.costo_unitario,
        Notas: item.estado,
      });
    });
    orden.incidentes.forEach((incidente) => {
      filasCompras.push({
        ...base,
        'Tipo Registro': 'Incidente',
        'ID Registro': incidente.id,
        Detalle: incidente.nota,
        Incidente: incidente.tipo,
        'Foto Incidente': incidente.foto_url ? 'Sí' : 'No',
        'Fecha Registro': fmt(incidente.fecha_hora),
        Usuario: nombreUsuario(db, incidente.usuario_id),
      });
    });
    orden.boletas.forEach((boleta) => {
      filasCompras.push({
        ...base,
        'Tipo Registro': 'Boleta',
        'ID Registro': boleta.id,
        Boleta: boleta.url ? 'Sí' : 'No',
        'Monto Boleta': boleta.monto,
        'Fecha Registro': fmt(boleta.fecha_hora),
        Usuario: nombreUsuario(db, boleta.usuario_id),
      });
    });
  });

  const columnasHerramientas = [
    'ID', 'Nombre', 'Estado', 'Destino', 'Responsable', 'Fecha Salida',
    'Retorno Previsto', 'Fallas', 'Foto', 'Creado', 'Actualizado',
  ];
  const filasHerramientas: Fila[] = db.tools_inventory.map((herramienta) => ({
    ID: herramienta.id,
    Nombre: herramienta.nombre,
    Estado: herramienta.estado,
    Destino: herramienta.salida_info?.destino ?? '',
    Responsable: herramienta.salida_info?.responsable ?? '',
    'Fecha Salida': fmt(herramienta.salida_info?.fecha_hora),
    'Retorno Previsto': fmt(herramienta.salida_info?.fecha_prevista_retorno),
    Fallas: lista(herramienta.fallas.map((falla) => `${fmt(falla.fecha_hora)} ${falla.descripcion}`)),
    Foto: herramienta.foto_url ? 'Sí' : 'No',
    Creado: fmt(herramienta.created_at),
    Actualizado: fmt(herramienta.updated_at),
  }));

  const columnasInventario = [
    'ID', 'Propietario', 'Material ID', 'Objeto', 'Cantidad', 'Unidad',
    'Ubicación', 'Notas', 'Foto', 'Creado', 'Actualizado',
  ];
  const filasInventario: Fila[] = db.personal_inventory.map((item) => ({
    ID: item.id,
    Propietario: nombreUsuario(db, item.owner_user_id),
    'Material ID': item.material_id_opcional ?? '',
    Objeto: item.nombre_objeto,
    Cantidad: item.cantidad,
    Unidad: item.unidad,
    Ubicación: item.ubicacion_guardado,
    Notas: item.notas,
    Foto: item.foto_url ? 'Sí' : 'No',
    Creado: fmt(item.created_at),
    Actualizado: fmt(item.updated_at),
  }));

  const columnasCatalogo = [
    'ID', 'Nombre', 'Categoría', 'Unidad', 'Propietario',
    'Costo Base', 'Precio Lista', 'Precio Piso', 'Actualizado',
  ];
  const filasCatalogo: Fila[] = db.materials_catalog.map((material) => ({
    ID: material.id,
    Nombre: material.nombre,
    Categoría: material.categoria,
    Unidad: material.unidad,
    Propietario: nombreUsuario(db, material.owner_user_id),
    'Costo Base': material.costo_base,
    'Precio Lista': material.precio_lista,
    'Precio Piso': material.precio_minimo_piso,
    Actualizado: fmt(material.updated_at),
  }));

  const columnasRecetas = [
    'ID', 'Modelo', 'Propietario', 'Materiales', 'Precio Sugerido', 'Imagen', 'Creado',
  ];
  const filasRecetas: Fila[] = db.product_recipes.map((receta) => ({
    ID: receta.id,
    Modelo: receta.nombre_modelo,
    Propietario: nombreUsuario(db, receta.owner_user_id),
    Materiales: lista(receta.materiales_base.map((m) => `${nombreMaterial(db, m.material_id)} x ${m.cantidad_por_unidad}`)),
    'Precio Sugerido': receta.precio_sugerido,
    Imagen: receta.imagen_url ? 'Sí' : 'No',
    Creado: fmt(receta.created_at),
  }));

  const columnasUsuarios = [
    'ID', 'Nombre', 'Email', 'PIN', 'Rol', 'Color Etiqueta', 'Tema', 'Activo', 'Creado',
  ];
  const filasUsuarios: Fila[] = db.users.map((usuario) => ({
    ID: usuario.id,
    Nombre: usuario.nombre,
    Email: usuario.email,
    PIN: usuario.pin,
    Rol: usuario.rol,
    'Color Etiqueta': usuario.etiqueta_color,
    Tema: usuario.tema_preferido,
    Activo: usuario.activo ? 'Sí' : 'No',
    Creado: fmt(usuario.created_at),
  }));

  const columnasFeed = [
    'ID', 'Autor', 'Tipo', 'Título', 'Mensaje', 'Foto', 'Fecha', 'Comentarios',
  ];
  const filasFeed: Fila[] = db.workshop_feed.map((post) => ({
    ID: post.id,
    Autor: nombreUsuario(db, post.autor_id),
    Tipo: post.tipo,
    Título: post.titulo,
    Mensaje: post.mensaje,
    Foto: post.foto_url ? 'Sí' : 'No',
    Fecha: fmt(post.created_at),
    Comentarios: lista(post.comentarios.map((c) => `${fmt(c.fecha_hora)} ${nombreUsuario(db, c.autor_id)}: ${c.mensaje}`)),
  }));

  const columnasCotizaciones = [
    'ID', 'Cliente', 'Etiqueta Usuario', 'Tipo', 'Unidades', 'Piezas', 'Kerf',
    'Costo Materiales', 'Mano Obra', 'Total Costo', 'Margen %', 'Precio Sugerido',
    'Creado', 'Notas',
  ];
  const filasCotizaciones: Fila[] = db.quotes_calculations.map((cotizacion) => ({
    ID: cotizacion.id,
    Cliente: cotizacion.cliente_nombre ?? db.customers.find((c) => c.id === cotizacion.cliente_id)?.nombre ?? '',
    'Etiqueta Usuario': nombreUsuario(db, cotizacion.user_tag_id),
    Tipo: cotizacion.tipo,
    Unidades: cotizacion.cantidad_unidades,
    Piezas: lista(cotizacion.piezas.map((p) => `${p.largo_mm}x${p.ancho_mm} mm x${p.cantidad}${p.tapacanto ? ' tapacanto' : ''}${p.veta ? ' veta' : ''}`)),
    Kerf: cotizacion.config_kerf,
    'Costo Materiales': cotizacion.costos.materiales,
    'Mano Obra': cotizacion.costos.mano_obra,
    'Total Costo': cotizacion.costos.total,
    'Margen %': cotizacion.margen_pct,
    'Precio Sugerido': cotizacion.precio_sugerido,
    Creado: fmt(cotizacion.created_at),
    Notas: cotizacion.notas ?? '',
  }));

  const hojas: Array<{ nombre: string; columnas: string[]; filas: Fila[] }> = [
    { nombre: 'Ventas y Ganancias', columnas: columnasVentas, filas: filasVentas },
    { nombre: 'Deudas Clientes', columnas: columnasDeudas, filas: filasDeudas },
    { nombre: 'Liquidacion Trabajadores', columnas: columnasLiquidacion, filas: filasLiquidacion },
    { nombre: 'Compras y Gastos', columnas: columnasCompras, filas: filasCompras },
    { nombre: 'Herramientas', columnas: columnasHerramientas, filas: filasHerramientas },
    { nombre: 'Inventario Personal', columnas: columnasInventario, filas: filasInventario },
    { nombre: 'Catalogo', columnas: columnasCatalogo, filas: filasCatalogo },
    { nombre: 'Recetas', columnas: columnasRecetas, filas: filasRecetas },
    { nombre: 'Usuarios', columnas: columnasUsuarios, filas: filasUsuarios },
    { nombre: 'Muro y Feed', columnas: columnasFeed, filas: filasFeed },
    { nombre: 'Cotizaciones', columnas: columnasCotizaciones, filas: filasCotizaciones },
  ];

  hojas.forEach(({ nombre, columnas, filas }) => {
    XLSX.utils.book_append_sheet(libro, crearHoja(filas, columnas), nombre);
  });

  const buffer = XLSX.write(libro, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  descargarBlob(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `carpinteria-reportes-${marcaArchivo(fechaIso, false)}.xlsx`,
  );
}

function analizarDataUrl(valor?: string | null): DatosDataUrl | null {
  if (!valor || !valor.startsWith('data:')) return null;
  const coma = valor.indexOf(',');
  if (coma === -1) return null;

  const cabecera = valor.slice(5, coma);
  const mime = cabecera.split(';')[0].trim().toLowerCase() || 'application/octet-stream';
  const esBase64 = /(?:^|;)\s*base64\b/i.test(cabecera);
  const datos = valor.slice(coma + 1);
  if (!datos) return null;

  return { mime, datos, esBase64 };
}

function extensionPorMime(mime: string): string {
  const conocidas: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/svg+xml': 'svg',
    'image/bmp': 'bmp',
    'image/heic': 'heic',
  };
  if (conocidas[mime]) return conocidas[mime];

  const subtipo = mime.split('/')[1] ?? '';
  const limpio = subtipo.replace(/[^a-z0-9]/gi, '').toLowerCase();
  return limpio || 'jpg';
}

function nombreSeguro(valor: string): string {
  const limpio = valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return limpio || 'sin-id';
}

function carpetaPorFecha(fechaIso: string, fechaRespaldo: string): string {
  const fecha = new Date(fechaIso);
  const referencia = Number.isNaN(fecha.getTime()) ? new Date(fechaRespaldo) : fecha;
  return `${referencia.getFullYear()}/${pad2(referencia.getMonth() + 1)}/`;
}

export async function exportZip(db: Database): Promise<void> {
  const fechaIso = new Date().toISOString();
  const zip = new JSZip();
  const rutasUsadas = new Set<string>();
  const filasIndice: Fila[] = [];

  function agregarFoto(
    tipo: string,
    prefijo: string,
    id: string,
    fechaIsoFoto: string,
    dataUrl: string,
  ): void {
    const dataUrlInfo = analizarDataUrl(dataUrl);
    if (!dataUrlInfo) return;

    const safeId = nombreSeguro(id);
    const extension = extensionPorMime(dataUrlInfo.mime);
    const carpeta = carpetaPorFecha(fechaIsoFoto, fechaIso);
    const base = `${prefijo}-${safeId}`;

    let nombreArchivo = `${base}.${extension}`;
    let ruta = `${carpeta}${nombreArchivo}`;
    let contador = 2;
    while (rutasUsadas.has(ruta)) {
      nombreArchivo = `${base}-${contador}.${extension}`;
      ruta = `${carpeta}${nombreArchivo}`;
      contador += 1;
    }
    rutasUsadas.add(ruta);

    const contenido = dataUrlInfo.esBase64
      ? dataUrlInfo.datos.replace(/\s/g, '')
      : (() => {
          try {
            return decodeURIComponent(dataUrlInfo.datos);
          } catch {
            return dataUrlInfo.datos;
          }
        })();

    zip.file(ruta, contenido, { base64: dataUrlInfo.esBase64 });
    filasIndice.push({
      Tipo: tipo,
      ID: id,
      Fecha: fmt(fechaIsoFoto) || fmt(fechaIso),
      Ruta: ruta,
    });
  }

  db.purchase_orders.forEach((orden) => {
    orden.boletas.forEach((boleta) => {
      agregarFoto('Boleta', 'boleta', boleta.id, boleta.fecha_hora, boleta.url);
    });
    orden.incidentes.forEach((incidente) => {
      if (incidente.foto_url) {
        agregarFoto('Incidente', 'incidente', incidente.id, incidente.fecha_hora, incidente.foto_url);
      }
    });
  });

  db.tools_inventory.forEach((herramienta) => {
    if (herramienta.foto_url) {
      agregarFoto('Herramienta', 'herramienta', herramienta.id, herramienta.updated_at, herramienta.foto_url);
    }
  });

  db.personal_inventory.forEach((item) => {
    if (item.foto_url) {
      agregarFoto('Inventario Personal', 'inventario', item.id, item.updated_at, item.foto_url);
    }
  });

  db.workshop_feed.forEach((post) => {
    if (post.foto_url) {
      agregarFoto('Muro y Feed', 'feed', post.id, post.created_at, post.foto_url);
    }
  });

  const libroIndice = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    libroIndice,
    crearHoja(filasIndice, ['Tipo', 'ID', 'Fecha', 'Ruta']),
    'Indice Fotos',
  );
  const indiceBuffer = XLSX.write(libroIndice, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  zip.file('index.xlsx', indiceBuffer);

  const admin = db.users.find((u) => u.rol === 'admin' && u.activo) ?? db.users[0];
  const exportadoPor = admin ? admin.nombre || admin.email || admin.id : 'sistema';
  zip.file('respaldo.json', JSON.stringify(crearRespaldo(db, exportadoPor, fechaIso), null, 2));

  const blob = await zip.generateAsync({ type: 'blob' });
  descargarBlob(blob, `boletas-y-fotos-${marcaArchivo(fechaIso, false)}.zip`);
}
