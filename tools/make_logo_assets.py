"""Limpieza local del logotipo y generación de iconos PWA (sin servicios externos)."""
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter, ImageStat

public = Path(r'D:\TRABAJOS UNAJ VI\CAR\public')
img = Image.open(public / 'logo-original.jpg').convert('RGB')
w, h = img.size

# Recorte simétrico: quita el borde donde está la marca de agua y deja el escudo centrado.
side = int(min(w, h) * 0.82)
left = (w - side) // 2
top = (h - side) // 2
clean = img.crop((left, top, left + side, top + side))

# Refuerzo: rellena la esquina inferior derecha con textura vecina y transición suave.
cw, ch = clean.size
patch = int(side * 0.22)
px0, py0 = cw - patch, ch - patch
origen = clean.crop((px0 - patch, py0, px0, ch))
destino = clean.crop((px0, py0, cw, ch))
mask = Image.new('L', (patch, patch), 0)
mp = mask.load()
rampa = max(8, patch // 8)
for y in range(patch):
    for x in range(patch):
        a = min(1.0, x / rampa, y / rampa)
        mp[x, y] = int(255 * a)
mask = mask.filter(ImageFilter.GaussianBlur(rampa / 3))
mezcla = Image.composite(origen, destino, mask)
clean.paste(mezcla, (px0, py0))

clean.save(public / 'logo-clean.png', optimize=True)

for nombre, size in [
    ('pwa-192x192.png', 192),
    ('pwa-512x512.png', 512),
    ('apple-touch-icon.png', 180),
    ('favicon.png', 64),
]:
    icono = clean.resize((size, size), Image.Resampling.LANCZOS)
    icono.save(public / nombre, optimize=True)

# Comprobación factual: la esquina limpia debe parecerse más a la esquina izquierda.
def media(im, box):
    return [round(v, 1) for v in ImageStat.Stat(im.crop(box)).mean]

q = side // 4
print('logo-clean', clean.size)
print('BL', media(clean, (0, ch - q, q, ch)))
print('BR', media(clean, (cw - q, ch - q, cw, ch)))
diff = ImageStat.Stat(ImageChops.difference(clean.crop((0, ch - q, q, ch)), clean.crop((cw - q, ch - q, cw, ch)))).mean
print('diff BL-BR', [round(v, 1) for v in diff])
for nombre in ['pwa-192x192.png', 'pwa-512x512.png', 'apple-touch-icon.png', 'favicon.png']:
    print(nombre, Image.open(public / nombre).size)
