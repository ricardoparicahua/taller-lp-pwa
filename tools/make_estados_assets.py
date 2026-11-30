"""Recorta estados-grid.jpg en 6 iconos PNG transparentes para Taller LP.

Uso: python tools/make_estados_assets.py
Requiere Pillow. La cuadrícula es 3 columnas x 2 filas; se eliminan los
separadores blancos, se limpia la estrella del recuadro 6 y se conserva
únicamente el trazo blanco con antialias suave sobre fondo transparente.
"""

from collections import deque
from pathlib import Path
from PIL import Image

BASE = Path(__file__).resolve().parents[1]
ORIGEN = BASE / "public" / "estados-grid.jpg"
DESTINO = BASE / "public" / "estados"

# Separadores detectados en la imagen original de 1127 x 928 px.
COLUMNAS = [(0, 366), (377, 759), (770, 1127)]
FILAS = [(0, 377), (401, 928)]
NOMBRES = [
    "estado-1-pendiente.png",
    "estado-2-en-camino.png",
    "estado-3-cargando.png",
    "estado-4-carga-lista.png",
    "estado-5-retorno.png",
    "estado-6-descargando.png",
]
AZUL = (34, 137, 195)
BLANCO = (255, 255, 255)
DENOMINADOR = sum(255 - c for c in AZUL)


def quitar_estrella(im: Image.Image) -> None:
    """Rellena con azul la esquina inferior derecha del recuadro 6."""
    ancho, alto = im.size
    px = im.load()
    for y in range(max(0, alto - 30), alto):
        for x in range(max(0, ancho - 32), ancho):
            px[x, y] = AZUL


def alpha_desde_blanco(pixel: tuple[int, int, int]) -> int:
    """0 = fondo azul, 255 = trazo blanco; interpola el antialias."""
    t = sum(c - AZUL[i] for i, c in enumerate(pixel)) / DENOMINADOR
    if t <= 0.52:
        return 0
    if t >= 0.78:
        return 255
    return int(round((t - 0.52) / 0.26 * 255))


def quitar_borde_blanco(mascara: Image.Image) -> None:
    """Elimina los componentes claros pegados al borde (separadores JPEG)."""
    w, h = mascara.size
    px = mascara.load()
    visitado = bytearray(w * h)
    bordes = [(x, 0) for x in range(w)] + [(x, h - 1) for x in range(w)]
    bordes += [(0, y) for y in range(h)] + [(w - 1, y) for y in range(h)]
    for sx, sy in bordes:
        if not px[sx, sy] or visitado[sy * w + sx]:
            continue
        cola = deque([(sx, sy)])
        visitado[sy * w + sx] = 1
        while cola:
            x, y = cola.popleft()
            px[x, y] = 0
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h and px[nx, ny] and not visitado[ny * w + nx]:
                    visitado[ny * w + nx] = 1
                    cola.append((nx, ny))


def procesar(celda: Image.Image, limpiar_estrella: bool) -> Image.Image:
    celda = celda.convert("RGB")
    if limpiar_estrella:
        quitar_estrella(celda)

    salida = Image.new("RGBA", celda.size, (255, 255, 255, 0))
    src = celda.load()
    dst = salida.load()
    for y in range(celda.height):
        for x in range(celda.width):
            a = alpha_desde_blanco(src[x, y])
            if a:
                dst[x, y] = (*BLANCO, a)

    mascara = salida.getchannel("A").point(lambda v: 255 if v > 0 else 0)
    quitar_borde_blanco(mascara)
    borrar = mascara.point(lambda v: 255 if v else 0)
    salida.putalpha(Image.composite(salida.getchannel("A"), Image.new("L", salida.size, 0), borrar))

    caja = salida.getchannel("A").getbbox()
    if not caja:
        raise RuntimeError("No se encontró trazo blanco en un recuadro")
    return salida.crop(caja)


def main() -> None:
    imagen = Image.open(ORIGEN).convert("RGB")
    DESTINO.mkdir(parents=True, exist_ok=True)

    idx = 0
    for fila, (y0, y1) in enumerate(FILAS):
        for col, (x0, x1) in enumerate(COLUMNAS):
            # Pequeño margen; el brillo de los separadores se limpia por componentes.
            celda = imagen.crop((x0 + 5, y0 + 5, x1 - 5, y1 - 5))
            limpio = procesar(celda, limpiar_estrella=(idx == 5))
            ruta = DESTINO / NOMBRES[idx]
            limpio.save(ruta, optimize=True)
            print(f"{ruta.relative_to(BASE)}: {limpio.size[0]}x{limpio.size[1]} px")
            idx += 1


if __name__ == "__main__":
    main()
