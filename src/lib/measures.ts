/** Utilidades de conversión y formato de medidas para carpintería. */

export interface MeasureResult {
  mm: number;
  cm: number;
  pulgadas: number;
  fraccion: string;
  pies: number;
  equivalencias: string[];
}

const MM_PER_INCH = 25.4;
const MM_PER_CM = 10;
const MM_PER_M = 1000;
const MM_PER_FOOT = 304.8;

/** Formatea un monto en soles: "S/ 250.00". */
export function formatMoney(n: number): string {
  const value = Number.isFinite(n) ? n : 0;
  return `S/ ${value.toFixed(2)}`;
}

/** Formatea un número con decimales configurables (por defecto 2). */
export function formatNum(n: number, decimals = 2): string {
  const value = Number.isFinite(n) ? n : 0;
  const d = Math.max(0, Math.floor(decimals));
  return value.toFixed(d);
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

/** Convierte pulgadas decimales a fracción comercial cercana (base 1/16). */
function toFractionInches(inches: number): string {
  if (!Number.isFinite(inches) || inches < 0) return '0"';
  const sign = inches < 0 ? '-' : '';
  const abs = Math.abs(inches);
  const totalSixteenths = Math.round(abs * 16);
  const whole = Math.floor(totalSixteenths / 16);
  const remainder = totalSixteenths % 16;

  if (remainder === 0) {
    return `${sign}${whole}"`;
  }

  const divisor = gcd(remainder, 16);
  const num = remainder / divisor;
  const den = 16 / divisor;
  if (whole === 0) {
    return `${sign}${num}/${den}"`;
  }
  return `${sign}${whole} ${num}/${den}"`;
}

function buildResult(mm: number): MeasureResult {
  const safeMm = Number.isFinite(mm) ? Math.max(0, mm) : 0;
  const cm = safeMm / MM_PER_CM;
  const pulgadas = safeMm / MM_PER_INCH;
  const pies = safeMm / MM_PER_FOOT;
  const fraccion = toFractionInches(pulgadas);

  const equivalencias = [
    `${formatNum(round(safeMm, 3), 3)} mm`,
    `${formatNum(round(cm, 3), 3)} cm`,
    `${formatNum(round(pulgadas, 4), 4)} in`,
    fraccion,
    `${formatNum(round(pies, 4), 4)} ft`,
  ];

  return {
    mm: round(safeMm, 4),
    cm: round(cm, 4),
    pulgadas: round(pulgadas, 4),
    fraccion,
    pies: round(pies, 4),
    equivalencias,
  };
}

function parseNumber(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^[-+]?\d*(?:\.\d+)?$/.test(normalized) || normalized === '' || normalized === '+' || normalized === '-' || normalized === '.') {
    return null;
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

function parseFraction(value: string): number | null {
  const match = value.trim().match(/^([-+]?\d+)\s*\/\s*([1-9]\d*)$/);
  if (!match) return null;
  const num = Number(match[1]);
  const den = Number(match[2]);
  if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
  return num / den;
}

function parseNumberOrFraction(value: string): number | null {
  return parseNumber(value) ?? parseFraction(value);
}

/**
 * Parsea una medida en texto y devuelve sus equivalencias.
 * Acepta mm, cm, m, pulgadas ("), fracciones, ft/pies, pies+pulgadas y números sueltos (mm).
 */
export function parseMeasure(input: string): MeasureResult | null {
  const raw = input.trim().toLowerCase();
  if (!raw) return null;

  // Formato pies + pulgadas: 2'6", 2' 6 1/2", 2 ft 6 in
  const feetInches = raw.match(
    /^([-+]?\d+(?:[.,]\d+)?)\s*(?:'|ft|pies?|pie)\s*(?:(\d+\s*\/\s*[1-9]\d*|\d+(?:[.,]\d+)?)\s*(?:"|in|pulgadas?|pulg)?)?$/,
  );
  if (feetInches) {
    const feet = parseNumber(feetInches[1]);
    const inches = feetInches[2] ? parseNumberOrFraction(feetInches[2]) : 0;
    if (feet === null || inches === null) return null;
    const mm = feet * MM_PER_FOOT + inches * MM_PER_INCH;
    return mm >= 0 ? buildResult(mm) : null;
  }

  // Pulgadas con fracción mixta: 2 3/4"
  const mixedInch = raw.match(/^([-+]?\d+)\s+(\d+\s*\/\s*[1-9]\d*)\s*(?:"|in|pulgadas?|pulg)$/);
  if (mixedInch) {
    const whole = parseNumber(mixedInch[1]);
    const frac = parseFraction(mixedInch[2]);
    if (whole === null || frac === null) return null;
    const sign = whole < 0 ? -1 : 1;
    const mm = (Math.abs(whole) + Math.abs(frac)) * sign * MM_PER_INCH;
    return mm >= 0 ? buildResult(mm) : null;
  }

  // Unidades explícitas
  const unitMatch = raw.match(/^(.+?)\s*(mm|cm|m|ft|pies?|pie|in|pulgadas?|pulg|"|')$/);
  if (unitMatch) {
    const valueRaw = unitMatch[1].trim();
    const unit = unitMatch[2];
    const value = parseNumberOrFraction(valueRaw);
    if (value === null) return null;

    let mm: number | null = null;
    if (unit === 'mm') mm = value;
    else if (unit === 'cm') mm = value * MM_PER_CM;
    else if (unit === 'm') mm = value * MM_PER_M;
    else if (unit === '"' || unit === 'in' || unit.startsWith('pulg')) mm = value * MM_PER_INCH;
    else if (unit === "'" || unit === 'ft' || unit.startsWith('pie')) mm = value * MM_PER_FOOT;

    if (mm === null || !Number.isFinite(mm) || mm < 0) return null;
    return buildResult(mm);
  }

  // Fracción suelta (se interpreta como pulgadas, ej. 3/4)
  const fractionOnly = parseFraction(raw);
  if (fractionOnly !== null) {
    const mm = fractionOnly * MM_PER_INCH;
    return mm >= 0 ? buildResult(mm) : null;
  }

  // Número suelto => mm
  const numberOnly = parseNumber(raw);
  if (numberOnly !== null) {
    return numberOnly >= 0 ? buildResult(numberOnly) : null;
  }

  return null;
}

/** Unidades seleccionables en los módulos de corte y aserrado. */
export type UnidadMedida = 'mm' | 'cm' | 'm' | 'in' | 'ft';

export const UNIDADES_MEDIDA: Array<{ id: UnidadMedida; label: string }> = [
  { id: 'mm', label: 'mm' },
  { id: 'cm', label: 'cm' },
  { id: 'm', label: 'm' },
  { id: 'in', label: 'pulgadas' },
  { id: 'ft', label: 'pies' },
];

const FACTORES_MM: Record<UnidadMedida, number> = {
  mm: 1,
  cm: MM_PER_CM,
  m: MM_PER_M,
  in: MM_PER_INCH,
  ft: MM_PER_FOOT,
};

/** Convierte un valor en la unidad elegida a milímetros. */
export function convertirAMm(valor: number, unidad: UnidadMedida): number {
  const n = Number.isFinite(valor) ? Math.max(0, valor) : 0;
  return round(n * FACTORES_MM[unidad], 4);
}

/** Convierte milímetros a la unidad elegida (para mostrar en los inputs). */
export function convertirDesdeMm(mm: number, unidad: UnidadMedida): number {
  const n = Number.isFinite(mm) ? Math.max(0, mm) : 0;
  return round(n / FACTORES_MM[unidad], 3);
}

/**
 * Igual que parseMeasure, pero un número sin unidad se interpreta en la unidad
 * seleccionada por el usuario. Textos con unidad explícita ("15 mm", "3/4\"")
 * se respetan igual que en la regla universal.
 */
export function parseMeasureConUnidad(input: string, unidad: UnidadMedida): MeasureResult | null {
  const texto = input.trim();
  if (!texto) return null;
  const base = parseMeasure(texto);
  if (!base) return null;

  const tieneUnidad = /(?:mm|cm|m|ft|pies?|pie|in|pulgadas?|pulg|"|')$/i.test(texto)
    || /^[-+]?\d+\s*\/\s*\d+$/.test(texto);
  if (tieneUnidad) return base;

  const valor = Number(texto.replace(',', '.'));
  if (!Number.isFinite(valor)) return base;
  return buildResult(valor * FACTORES_MM[unidad]);
}

/**
 * Normaliza texto numérico mientras se escribe: permite vaciar el campo,
 * conserva el punto decimal pendiente ("0.") y quita ceros pegados ("04.80" → "4.80").
 */
export function normalizarNumero(texto: string): string {
  if (texto === '' || texto === '.' || texto === ',' || texto === '-' || texto === '-.') return texto;
  const usaComa = texto.includes(',');
  let salida = texto.replace(',', '.');
  if (!/^[-+]?\d*\.?\d*$/.test(salida)) return texto;
  // Solo se recortan ceros iniciales cuando detrás viene otro dígito; así "0." sigue escribible.
  salida = salida.replace(/^([-+]?)0+(?=\d)/, '$1');
  return usaComa ? salida.replace('.', ',') : salida;
}
