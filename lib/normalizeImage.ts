import { IMAGE_RENDER_DIMENSION } from './constants';

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });

/**
 * Letterbox a floor plan onto a white square canvas so source framing matches
 * the 1024×1024 AI render and before/after comparisons line up.
 */
export const normalizeToRenderSquare = async (
  dataUrl: string,
  size = IMAGE_RENDER_DIMENSION
): Promise<string> => {
  if (typeof window === 'undefined') {
    return dataUrl;
  }

  const img = await loadImage(dataUrl);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w <= 0 || h <= 0) {
    throw new Error('Invalid image dimensions');
  }

  if (w === size && h === size) {
    return dataUrl;
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not get canvas context');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  const scale = Math.min(size / w, size / h);
  const drawW = w * scale;
  const drawH = h * scale;
  ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);

  return canvas.toDataURL('image/png');
};
