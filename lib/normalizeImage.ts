import { IMAGE_RENDER_DIMENSION } from './constants';

const TRIM_THRESHOLD = 251;
const TRIM_PADDING_RATIO = 0.01;
const TRIM_PADDING_MIN = 8;

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });

export type ContentBounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

/** Pure helper — scan RGBA pixels for non-white content. */
export const findContentBounds = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = TRIM_THRESHOLD
): ContentBounds | null => {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];

      if (a < 16 || (r >= threshold && g >= threshold && b >= threshold)) {
        continue;
      }

      if (x < minX) {
        minX = x;
      }
      if (y < minY) {
        minY = y;
      }
      if (x > maxX) {
        maxX = x;
      }
      if (y > maxY) {
        maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  return { minX, minY, maxX, maxY };
};

export type PrepareSourceImageOptions = {
  /** Trim near-white margins before letterboxing (recommended for PDF renders). */
  trim?: boolean;
  size?: number;
};

/**
 * Crop near-white margins so the floor plan fills the frame similarly to PNG uploads.
 */
export const trimContentBounds = async (dataUrl: string): Promise<string> => {
  if (typeof window === 'undefined') {
    return dataUrl;
  }

  const img = await loadImage(dataUrl);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w <= 0 || h <= 0) {
    throw new Error('Invalid image dimensions');
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Could not get canvas context');
  }

  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, w, h);
  const bounds = findContentBounds(imageData.data, w, h);
  if (!bounds) {
    return dataUrl;
  }

  const pad = Math.max(
    TRIM_PADDING_MIN,
    Math.round(Math.max(w, h) * TRIM_PADDING_RATIO)
  );
  const cropX = Math.max(0, bounds.minX - pad);
  const cropY = Math.max(0, bounds.minY - pad);
  const cropW = Math.min(w - cropX, bounds.maxX - bounds.minX + 1 + pad * 2);
  const cropH = Math.min(h - cropY, bounds.maxY - bounds.minY + 1 + pad * 2);

  if (cropW <= 0 || cropH <= 0 || (cropW === w && cropH === h)) {
    return dataUrl;
  }

  const cropped = document.createElement('canvas');
  cropped.width = cropW;
  cropped.height = cropH;

  const cropCtx = cropped.getContext('2d');
  if (!cropCtx) {
    throw new Error('Could not get canvas context');
  }

  cropCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  return cropped.toDataURL('image/png');
};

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

  if (w === size && h === size && dataUrl.startsWith('data:image/png')) {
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

const assertPreparedImage = async (
  dataUrl: string,
  size = IMAGE_RENDER_DIMENSION
): Promise<string> => {
  if (!dataUrl.startsWith('data:image/png')) {
    throw new Error('Prepared image must be PNG');
  }

  const img = await loadImage(dataUrl);
  if (img.naturalWidth !== size || img.naturalHeight !== size) {
    throw new Error(
      `Prepared image must be ${size}×${size}, got ${img.naturalWidth}×${img.naturalHeight}`
    );
  }

  return dataUrl;
};

/**
 * Trim (optional), letterbox to square, and validate AI-ready PNG output.
 */
export const prepareSourceImage = async (
  dataUrl: string,
  options: PrepareSourceImageOptions = {}
): Promise<string> => {
  const { trim = false, size = IMAGE_RENDER_DIMENSION } = options;

  if (typeof window === 'undefined') {
    return dataUrl;
  }

  let current = dataUrl;
  if (trim) {
    current = await trimContentBounds(current);
  }
  current = await normalizeToRenderSquare(current, size);
  return assertPreparedImage(current, size);
};

/** Returns true when the image has meaningful non-white pixels. */
export const imageHasContent = async (dataUrl: string): Promise<boolean> => {
  if (typeof window === 'undefined') {
    return true;
  }

  const img = await loadImage(dataUrl);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w <= 0 || h <= 0) {
    return false;
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return false;
  }

  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, w, h);
  return findContentBounds(imageData.data, w, h) !== null;
};
