export type VoiceIntent = 'compra' | 'venta' | 'inventario' | 'aviso' | 'desconocido';

export interface VoiceDraft {
  intent: VoiceIntent;
  titulo: string;
  resumen: string;
  datos: Record<string, string | number>;
  destino: 'purchases' | 'sales' | 'workshop' | 'dashboard';
  confianza: number;
}

const NUM_WORDS: Record<string, number> = {
  cero: 0,
  un: 1,
  uno: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiuno: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
  cien: 100,
  ciento: 100,
  doscientos: 200,
  doscientas: 200,
  trescientos: 300,
  trescientas: 300,
  cuatrocientos: 400,
  cuatrocientas: 400,
  quinientos: 500,
  quinientas: 500,
  seiscientos: 600,
  seiscientas: 600,
  setecientos: 700,
  setecientas: 700,
  ochocientos: 800,
  ochocientas: 800,
  novecientos: 900,
  novecientas: 900,
  mil: 1000,
};

const PAYMENT_METHODS: Array<{ key: string; label: string }> = [
  { key: 'yape', label: 'Yape' },
  { key: 'plin', label: 'Plin' },
  { key: 'efectivo', label: 'Efectivo' },
  { key: 'transferencia', label: 'Transferencia' },
];

const OWNER_STOPWORDS = new Set([
  'melamina', 'madera', 'mdf', 'triplay', 'plancha', 'planchas', 'caja', 'cajas',
  'tornillo', 'tornillos', 'bisagra', 'bisagras', 'mesa', 'mesas', 'silla', 'sillas',
  'puerta', 'puertas', 'cajon', 'cajones', 'blanca', 'blanco', 'negra', 'negro',
  'milimetros', 'mm', 'cm', 'metros', 'litros', 'kilos', 'unidad', 'unidades',
  'cliente', 'senor', 'senora', 'equipo', 'taller', 'obra', 'camion',
]);

/** Normaliza texto para comparaciones: minúsculas, sin acentos, espacios simples. */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Convierte palabras numéricas y dígitos a valores numéricos en orden de aparición. */
function extractNumbers(text: string): number[] {
  const norm = normalize(text);
  const tokens = norm.split(' ').filter(Boolean);
  const numbers: number[] = [];
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    if (/^\d+(?:[.,]\d+)?$/.test(token)) {
      numbers.push(Number(token.replace(',', '.')));
      i += 1;
      continue;
    }

    // Intenta parsear secuencia de palabras numéricas (ej. "doscientos cincuenta", "mil doscientos").
    let j = i;
    let total = 0;
    let current = 0;
    let consumed = false;
    while (j < tokens.length) {
      const t = tokens[j];
      const val = NUM_WORDS[t];
      if (val === undefined) break;
      consumed = true;
      if (val === 1000) {
        current = (current === 0 ? 1 : current) * 1000;
        total += current;
        current = 0;
      } else if (val === 100 && current === 0) {
        current = 100;
      } else if (val >= 100) {
        current += val;
      } else if (val >= 30) {
        current += val;
      } else {
        current += val;
      }
      j += 1;
      // Permite conectores implícitos; se detiene cuando ya no hay palabra numérica.
      if (j < tokens.length && tokens[j] === 'y' && NUM_WORDS[tokens[j + 1]] !== undefined && NUM_WORDS[tokens[j + 1]] < 100) {
        j += 1;
      }
    }

    if (consumed) {
      numbers.push(total + current);
      i = j;
    } else {
      i += 1;
    }
  }
  return numbers;
}

function extractPaymentMethod(text: string): string | undefined {
  const norm = normalize(text);
  for (const method of PAYMENT_METHODS) {
    if (norm.includes(method.key)) return method.label;
  }
  return undefined;
}

/** Extrae nombres propios después de "de" como dueños de ítems, evitando palabras comunes. */
function extractOwners(original: string): string[] {
  const owners: string[] = [];
  const re = /\bde\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)?)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(original)) !== null) {
    const name = match[1].trim();
    const key = normalize(name);
    if (!OWNER_STOPWORDS.has(key) && !owners.includes(name)) {
      owners.push(name);
    }
  }
  return owners;
}

/** Extrae ubicación tras "guardar en", "en la", "en el". */
function extractLocation(text: string): string | undefined {
  const norm = normalize(text);
  const markers = ['guardar en ', 'en la ', 'en el ', 'en los ', 'en las '];
  let bestIdx = -1;
  let bestMarker = '';
  for (const marker of markers) {
    const idx = norm.indexOf(marker);
    if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
      bestIdx = idx;
      bestMarker = marker;
    }
  }
  if (bestIdx === -1) return undefined;
  // Extrae desde el texto original buscando el marcador en forma normalizada.
  const rawLower = text.toLowerCase();
  // Fallback simple: buscar marcador en original normalizado por reemplazo directo.
  const markerNorm = bestMarker.trim();
  const re = new RegExp(`${markerNorm.replace(/\s+/g, '\\s+')}\\s+(.+)$`, 'i');
  const m = rawLower.normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(re);
  if (m) {
    // Mapea índice aproximado al original.
    const startInNorm = (m.index ?? 0) + m[0].length - m[1].length;
    const originalSlice = sliceOriginalByNormalizedIndex(text, startInNorm);
    return cleanExtracted(originalSlice);
  }
  // Último recurso: usa la porción desde bestIdx en texto normalizado no es ideal; intenta por original.
  const origRe = /(guardar\s+en|en\s+la|en\s+el|en\s+los|en\s+las)\s+(.+)$/i;
  const om = text.match(origRe);
  return om ? cleanExtracted(om[2]) : undefined;
}

function sliceOriginalByNormalizedIndex(original: string, normIndex: number): string {
  let n = 0;
  for (let i = 0; i < original.length; i++) {
    const ch = original[i]
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (n >= normIndex) return original.slice(i);
    n += ch.length;
  }
  return '';
}

function cleanExtracted(value: string): string {
  return value.replace(/[.,;:!?]+$/g, '').trim();
}

function extractClient(text: string): string | undefined {
  const m = text.match(/\b(?:al\s+cliente|cliente|para)\s+(?:el\s+|la\s+|los\s+|las\s+)?(.+?)(?:,|\bpag[oó]|\bpor\s+yape|\bpor\s+plin|\bpor\s+efectivo|\bpor\s+transferencia|$)/i);
  if (m) return cleanExtracted(m[1]);
  return undefined;
}

function extractPaidAmount(text: string): number | undefined {
  const norm = normalize(text);
  const m = norm.match(/\bpago\s+(\d+(?:[.,]\d+)?|[a-z\s]+?)(?=\s*(?:por\s+(?:yape|plin|efectivo|transferencia)|soles|s\/\.?|$))/i);
  if (m) {
    const nums = extractNumbers(m[1]);
    if (nums.length > 0) return nums[0];
  }
  // Busca monto cerca de método de pago.
  const pm = norm.match(/(\d+(?:[.,]\d+)?|cien|quinientos|doscientos|trescientos|mil)\s*(?:soles|s\/\.?)?\s*(?:por\s+)?(?:yape|plin|efectivo|transferencia)/i);
  if (pm) {
    const nums = extractNumbers(pm[1]);
    if (nums.length > 0) return nums[0];
  }
  return undefined;
}

function detectIntent(norm: string): VoiceIntent {
  const hasCompra = /\b(pedir|comprar|compra|adquirir|reponer|abastecer|traer|necesito comprar)\b/.test(norm);
  const hasVenta = /\b(vender|venta|vendimos|cobrar|facturar)\b/.test(norm);
  const hasInventario = /\b(guardar|almacenar|inventario|ubicar|colocar|depositar)\b/.test(norm);
  const hasAviso = /\b(avisar|aviso|comunicar|informar|notificar|mensaje|anunciar)\b/.test(norm);

  const scores: Array<[VoiceIntent, number]> = [
    ['compra', hasCompra ? 1 : 0],
    ['venta', hasVenta ? 1 : 0],
    ['inventario', hasInventario ? 1 : 0],
    ['aviso', hasAviso ? 1 : 0],
  ];
  scores.sort((a, b) => b[1] - a[1]);
  if (scores[0][1] === 0) return 'desconocido';
  // Prioridad ante empate: acciones más específicas.
  const top = scores.filter((s) => s[1] === scores[0][1]).map((s) => s[0]);
  if (top.includes('inventario') && /\bguardar\b/.test(norm)) return 'inventario';
  if (top.includes('aviso') && /\bavisar\b/.test(norm)) return 'aviso';
  if (top.includes('venta') && /\bvender\b/.test(norm)) return 'venta';
  if (top.includes('compra') && /\b(pedir|comprar)\b/.test(norm)) return 'compra';
  return scores[0][0];
}

function extractProducts(text: string): string {
  // Quita verbo inicial y parte de cliente/pago para dejar productos legibles.
  let s = text.trim();
  s = s.replace(/^(vender|venta|vendimos)\s+/i, '');
  s = s.replace(/\b(al\s+cliente|cliente)\b.+$/i, '');
  s = s.replace(/,?\s*pag[oó].+$/i, '');
  s = s.replace(/,?\s*por\s+(yape|plin|efectivo|transferencia).+$/i, '');
  return cleanExtracted(s);
}

function extractPurchaseItems(text: string): string {
  let s = text.trim();
  s = s.replace(/^(pedir|comprar|compra|adquirir|reponer|abastecer|traer|necesito comprar)\s+/i, '');
  s = s.replace(/\b(para|a nombre de)\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)?$/i, '');
  return cleanExtracted(s);
}

function extractRecipient(text: string): string | undefined {
  const m = text.match(/\b(?:para|a nombre de|solicitado por)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)?)/);
  if (m) return m[1].trim();
  return undefined;
}

function parseCompra(text: string): VoiceDraft {
  const items = extractPurchaseItems(text);
  const numbers = extractNumbers(text);
  const cantidadTotal = numbers.length > 0 ? numbers.reduce((a, b) => a + b, 0) : 0;
  const usuarioDestino = extractRecipient(text);
  const datos: Record<string, string | number> = {
    items: items || text.trim(),
    cantidad_total: cantidadTotal,
  };
  if (usuarioDestino) datos.usuario_destino = usuarioDestino;
  const confianza = items ? Math.min(0.95, 0.6 + (numbers.length > 0 ? 0.2 : 0) + (usuarioDestino ? 0.1 : 0)) : 0.55;
  return {
    intent: 'compra',
    titulo: 'Solicitud de compra',
    resumen: items
      ? `Se entendió una compra: ${items}${usuarioDestino ? `, para ${usuarioDestino}` : ''}.`
      : 'Se entendió una solicitud de compra, pero faltan detalles de los ítems.',
    datos,
    destino: 'purchases',
    confianza,
  };
}

function parseVenta(text: string): VoiceDraft {
  const cliente = extractClient(text);
  const pagado = extractPaidAmount(text);
  const metodoPago = extractPaymentMethod(text);
  const productos = extractProducts(text);
  const owners = extractOwners(text);
  const datos: Record<string, string | number> = {
    productos: productos || text.trim(),
    roles: owners.join(', '),
  };
  if (cliente) datos.cliente = cliente;
  if (pagado !== undefined) datos.pagado = pagado;
  if (metodoPago) datos.metodo_pago = metodoPago;

  let confianza = 0.55;
  if (productos) confianza += 0.15;
  if (cliente) confianza += 0.1;
  if (pagado !== undefined) confianza += 0.1;
  if (metodoPago) confianza += 0.05;
  if (owners.length > 0) confianza += 0.05;

  const partes: string[] = [];
  if (productos) partes.push(productos);
  if (cliente) partes.push(`cliente ${cliente}`);
  if (pagado !== undefined) partes.push(`pagó ${pagado}${metodoPago ? ` por ${metodoPago}` : ''}`);
  else if (metodoPago) partes.push(`pago por ${metodoPago}`);

  return {
    intent: 'venta',
    titulo: 'Registro de venta',
    resumen: partes.length > 0 ? `Se entendió una venta: ${partes.join(', ')}.` : 'Se entendió una venta, pero faltan detalles.',
    datos,
    destino: 'sales',
    confianza: Math.min(0.97, confianza),
  };
}

function parseInventario(text: string): VoiceDraft {
  const numbers = extractNumbers(text);
  const cantidad = numbers.length > 0 ? numbers[0] : undefined;
  const ubicacion = extractLocation(text);

  let objeto = text.trim();
  objeto = objeto.replace(/^(guardar|almacenar|inventario|ubicar|colocar|depositar)\s+/i, '');
  if (cantidad !== undefined) {
    // Quita la primera cantidad al inicio del objeto si está presente.
    objeto = objeto.replace(/^(\d+(?:[.,]\d+)?|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+/i, '');
  }
  if (ubicacion) {
    const ubiNorm = normalize(ubicacion);
    const objNorm = normalize(objeto);
    const idx = objNorm.indexOf(ubiNorm);
    if (idx > 0) {
      // Remueve ubicación y preposición del objeto usando heurística sobre original.
      objeto = objeto.replace(/\s*(guardar\s+en|en\s+la|en\s+el|en\s+los|en\s+las)\s+.+$/i, '');
    } else {
      objeto = objeto.replace(/\s*(guardar\s+en|en\s+la|en\s+el|en\s+los|en\s+las)\s+.+$/i, '');
    }
  }
  objeto = cleanExtracted(objeto);

  const datos: Record<string, string | number> = {
    objeto: objeto || text.trim(),
  };
  if (cantidad !== undefined) datos.cantidad = cantidad;
  if (ubicacion) datos.ubicacion = ubicacion;

  let confianza = 0.55;
  if (objeto) confianza += 0.15;
  if (cantidad !== undefined) confianza += 0.15;
  if (ubicacion) confianza += 0.1;

  const partes: string[] = [];
  if (cantidad !== undefined) partes.push(`${cantidad}`);
  if (objeto) partes.push(objeto);
  if (ubicacion) partes.push(`en ${ubicacion}`);

  return {
    intent: 'inventario',
    titulo: 'Guardar en inventario',
    resumen: partes.length > 0 ? `Se entendió guardar en inventario: ${partes.join(' ')}.` : 'Se entendió una acción de inventario, pero faltan detalles.',
    datos,
    destino: 'workshop',
    confianza: Math.min(0.97, confianza),
  };
}

function parseAviso(text: string): VoiceDraft {
  let mensaje = text.trim();
  mensaje = mensaje.replace(/^(avisar|aviso|comunicar|informar|notificar|mensaje|anunciar)\s+(al\s+equipo\s+)?(que\s+)?/i, '');
  mensaje = cleanExtracted(mensaje);
  const titulo = mensaje.length > 48 ? `${mensaje.slice(0, 45).trim()}...` : (mensaje || 'Aviso del equipo');
  const datos: Record<string, string | number> = {
    titulo: titulo || 'Aviso del equipo',
    mensaje: mensaje || text.trim(),
  };
  const confianza = mensaje ? 0.9 : 0.6;
  return {
    intent: 'aviso',
    titulo: 'Aviso para el equipo',
    resumen: mensaje ? `Se entendió un aviso: ${mensaje}.` : 'Se entendió un aviso, pero no se capturó el mensaje.',
    datos,
    destino: 'dashboard',
    confianza,
  };
}

export function parseVoiceCommand(texto: string): VoiceDraft {
  const raw = (texto ?? '').trim();
  if (!raw) {
    return {
      intent: 'desconocido',
      titulo: 'Comando no entendido',
      resumen: 'No se entendió el comando de voz porque el texto está vacío.',
      datos: {},
      destino: 'dashboard',
      confianza: 0,
    };
  }

  const norm = normalize(raw);
  const intent = detectIntent(norm);

  switch (intent) {
    case 'compra':
      return parseCompra(raw);
    case 'venta':
      return parseVenta(raw);
    case 'inventario':
      return parseInventario(raw);
    case 'aviso':
      return parseAviso(raw);
    default:
      return {
        intent: 'desconocido',
        titulo: 'Comando no entendido',
        resumen: `No se entendió el comando: "${raw}". Intenta con frases como "Pedir...", "Vender...", "Guardar..." o "Avisar...".`,
        datos: { texto_original: raw },
        destino: 'dashboard',
        confianza: 0,
      };
  }
}
