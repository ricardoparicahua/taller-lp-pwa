/** Comprime fotos en el cliente a <150 KB antes de guardarlas en IndexedDB/nube. */
export async function comprimirFoto(file: File, maxKB = 150): Promise<string> {
  const dataUrl = await leerArchivo(file);
  const img = await cargarImagen(dataUrl);
  let escala = 1;
  const maxLado = 1400;
  if (Math.max(img.width, img.height) > maxLado) escala = maxLado / Math.max(img.width, img.height);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * escala));
  canvas.height = Math.max(1, Math.round(img.height * escala));
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  let calidad = 0.82;
  let out = canvas.toDataURL('image/jpeg', calidad);
  while (out.length > maxKB * 1024 && calidad > 0.35) {
    calidad -= 0.12;
    out = canvas.toDataURL('image/jpeg', calidad);
  }
  return out;
}

function leerArchivo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function cargarImagen(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
