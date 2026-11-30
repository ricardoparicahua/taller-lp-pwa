/** Optimización de corte tipo shelf/first-fit decreasing para tableros. */

export interface CutPieceInput {
  id: string;
  largo_mm: number;
  ancho_mm: number;
  cantidad: number;
  etiqueta?: string;
  tapacanto?: boolean;
  veta?: boolean;
}

export interface PlacedPiece {
  id: string;
  etiqueta: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotada: boolean;
  tapacanto: boolean;
  veta: boolean;
}

export interface CutResult {
  piezas: PlacedPiece[];
  ancho_usado: number;
  alto_usado: number;
  eficiencia: number;
  sobrante_pct: number;
  sin_cabida: CutPieceInput[];
}

interface ExpandedPiece {
  sourceId: string;
  etiqueta: string;
  w: number;
  h: number;
  tapacanto: boolean;
  veta: boolean;
  original: CutPieceInput;
}

interface Shelf {
  y: number;
  height: number;
  usedWidth: number;
}

function round1(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

function normalizePiece(piece: CutPieceInput): CutPieceInput {
  return {
    ...piece,
    largo_mm: Number.isFinite(piece.largo_mm) ? Math.max(0, piece.largo_mm) : 0,
    ancho_mm: Number.isFinite(piece.ancho_mm) ? Math.max(0, piece.ancho_mm) : 0,
    cantidad: Number.isFinite(piece.cantidad) ? Math.max(0, Math.floor(piece.cantidad)) : 0,
  };
}

function fitsOnBoard(w: number, h: number, boardW: number, boardH: number): boolean {
  return w > 0 && h > 0 && w <= boardW + 1e-9 && h <= boardH + 1e-9;
}

function chooseOrientation(
  piece: ExpandedPiece,
  boardW: number,
  boardH: number,
): { w: number; h: number; rotada: boolean } | null {
  const normal = { w: piece.w, h: piece.h, rotada: false };
  const rotated = { w: piece.h, h: piece.w, rotada: true };

  const normalOk = fitsOnBoard(normal.w, normal.h, boardW, boardH);
  const rotatedOk = !piece.veta && fitsOnBoard(rotated.w, rotated.h, boardW, boardH);

  if (!normalOk && !rotatedOk) return null;
  if (normalOk && !rotatedOk) return normal;
  if (!normalOk && rotatedOk) return rotated;

  // Heurística: preferir menor altura para aprovechar estantes; si empata, menor ancho.
  if (rotated.h < normal.h || (rotated.h === normal.h && rotated.w < normal.w)) {
    return rotated;
  }
  return normal;
}

/**
 * Optimiza el corte de piezas sobre un tablero rectangular.
 * Usa heurística shelf/first-fit decreasing por altura, con rotación opcional y kerf.
 */
export function optimizarCorte(
  tablero_largo_mm: number,
  tablero_ancho_mm: number,
  kerf_mm: number,
  piezas: CutPieceInput[],
): CutResult {
  const boardW = Number.isFinite(tablero_largo_mm) ? Math.max(0, tablero_largo_mm) : 0;
  const boardH = Number.isFinite(tablero_ancho_mm) ? Math.max(0, tablero_ancho_mm) : 0;
  const kerf = Number.isFinite(kerf_mm) ? Math.max(0, kerf_mm) : 0;

  const normalized = piezas.map(normalizePiece);
  const sinCabida: CutPieceInput[] = [];
  const expanded: ExpandedPiece[] = [];

  for (const p of normalized) {
    if (p.cantidad <= 0) continue;
    const canNormal = fitsOnBoard(p.largo_mm, p.ancho_mm, boardW, boardH);
    const canRotated = !p.veta && fitsOnBoard(p.ancho_mm, p.largo_mm, boardW, boardH);
    if (!canNormal && !canRotated) {
      sinCabida.push(p);
      continue;
    }
    for (let i = 0; i < p.cantidad; i += 1) {
      expanded.push({
        sourceId: p.id,
        etiqueta: p.etiqueta?.trim() || p.id,
        w: p.largo_mm,
        h: p.ancho_mm,
        tapacanto: p.tapacanto === true,
        veta: p.veta === true,
        original: p,
      });
    }
  }

  // Ordenar por altura descendente, luego ancho y área para mejorar empaquetado.
  expanded.sort((a, b) => {
    const ah = Math.max(a.h, a.veta ? a.h : a.w);
    const bh = Math.max(b.h, b.veta ? b.h : b.w);
    if (bh !== ah) return bh - ah;
    const aw = Math.max(a.w, a.h);
    const bw = Math.max(b.w, b.h);
    if (bw !== aw) return bw - aw;
    return b.w * b.h - a.w * a.h;
  });

  const shelves: Shelf[] = [];
  const placed: PlacedPiece[] = [];

  for (const piece of expanded) {
    let placedPiece: PlacedPiece | null = null;

    // First-fit: intentar en estantes existentes.
    for (const shelf of shelves) {
      const orientation = chooseOrientation(piece, boardW, shelf.height);
      if (!orientation) continue;
      const gap = shelf.usedWidth > 0 ? kerf : 0;
      const x = shelf.usedWidth + gap;
      if (x + orientation.w <= boardW + 1e-9 && orientation.h <= shelf.height + 1e-9) {
        shelf.usedWidth = x + orientation.w;
        placedPiece = {
          id: piece.sourceId,
          etiqueta: piece.etiqueta,
          x,
          y: shelf.y,
          w: orientation.w,
          h: orientation.h,
          rotada: orientation.rotada,
          tapacanto: piece.tapacanto,
          veta: piece.veta,
        };
        break;
      }
    }

    if (!placedPiece) {
      const orientation = chooseOrientation(piece, boardW, boardH);
      if (!orientation) {
        sinCabida.push(piece.original);
        continue;
      }

      const last = shelves[shelves.length - 1];
      const y = last ? last.y + last.height + kerf : 0;
      if (y + orientation.h > boardH + 1e-9 || orientation.w > boardW + 1e-9) {
        sinCabida.push(piece.original);
        continue;
      }

      const shelf: Shelf = { y, height: orientation.h, usedWidth: orientation.w };
      shelves.push(shelf);
      placedPiece = {
        id: piece.sourceId,
        etiqueta: piece.etiqueta,
        x: 0,
        y,
        w: orientation.w,
        h: orientation.h,
        rotada: orientation.rotada,
        tapacanto: piece.tapacanto,
        veta: piece.veta,
      };
    }

    placed.push(placedPiece);
  }

  let anchoUsado = 0;
  let altoUsado = 0;
  let areaPiezas = 0;
  for (const p of placed) {
    anchoUsado = Math.max(anchoUsado, p.x + p.w);
    altoUsado = Math.max(altoUsado, p.y + p.h);
    areaPiezas += p.w * p.h;
  }

  const areaTableroUsado = anchoUsado * altoUsado;
  const eficiencia = areaTableroUsado > 0 ? round1((areaPiezas / areaTableroUsado) * 100) : 0;
  const sobrantePct = areaTableroUsado > 0 ? round1(Math.max(0, 100 - eficiencia)) : 0;

  return {
    piezas: placed,
    ancho_usado: round1(anchoUsado),
    alto_usado: round1(altoUsado),
    eficiencia,
    sobrante_pct: sobrantePct,
    sin_cabida: sinCabida,
  };
}
