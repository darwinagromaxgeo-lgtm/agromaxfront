/** Stored logos must stay under the backend limit (400 000 characters as a data URL). */
const MAX_LENGTH = 380_000;

const loadImage = (file: File) => new Promise<HTMLImageElement>((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
  image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen. Usa un archivo PNG o JPG')); };
  image.src = url;
});

/**
 * Resizes the logo so it prints sharply but stays light: PNG keeps transparency;
 * a white-background JPG is the fallback for heavy photographic logos.
 */
export async function prepareLogo(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Elige una imagen (PNG o JPG)');
  if (file.size > 8 * 1024 * 1024) throw new Error('La imagen pesa más de 8 MB. Usa una más liviana');
  const image = await loadImage(file);
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('La imagen está vacía');
  const render = (maxWidth: number, maxHeight: number, type: 'image/png' | 'image/jpeg') => {
    const scale = Math.min(1, maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d')!;
    if (type === 'image/jpeg') { context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height); }
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL(type, 0.88);
  };
  for (const [width, height] of [[720, 360], [560, 280], [420, 210]]) {
    const png = render(width, height, 'image/png');
    if (png.length <= MAX_LENGTH) return png;
  }
  const jpeg = render(560, 280, 'image/jpeg');
  if (jpeg.length <= MAX_LENGTH) return jpeg;
  throw new Error('No se pudo reducir el logo lo suficiente. Prueba con una imagen más simple');
}
