import { PUTER_WORKER_URL } from './constants';

export const HOSTING_CONFIG_KEY = 'floorplan_hosting_config';
export const HOSTING_DOMAIN_SUFFIX = '.puter.site';

export const isHostedUrl = (value: unknown): value is string =>
  typeof value === 'string' && value.includes(HOSTING_DOMAIN_SUFFIX);

/** Normalize `isPublic` from API/KV (avoid JS truthy traps, e.g. string `"false"` is truthy). */
export const projectIsPublic = (value: unknown): boolean => {
  if (value === false || value === 0 || value === '0' || value === 'false') {
    return false;
  }
  return value === true || value === 'true' || value === 1 || value === '1';
};

/** Puter user drive path returned by `uploadProjectImageToUserCloud` (private; use worker asset route). */
export const isUserCloudImageRef = (value: unknown): value is string =>
  typeof value === 'string' && value.startsWith('projects/');

/** Anonymous viewer URL for a mirrored public project image (worker `public-asset` route). */
export const buildPublicProjectAssetUrl = (
  token: string,
  file: 'source' | 'rendered'
): string | null => {
  if (!PUTER_WORKER_URL || !token) {
    return null;
  }
  try {
    const u = new URL(`${PUTER_WORKER_URL}/api/projects/public-asset`);
    u.searchParams.set('token', token);
    u.searchParams.set('file', file);
    return u.toString();
  } catch {
    return null;
  }
};

/** True when `url` is this app’s worker `GET .../public-asset` (e.g. home gallery `stored`). */
export const isPublicProjectAssetUrl = (value: unknown): value is string => {
  if (typeof value !== 'string' || !PUTER_WORKER_URL) {
    return false;
  }
  try {
    const u = new URL(value);
    const base = new URL(PUTER_WORKER_URL);
    return (
      u.origin === base.origin &&
      u.pathname.replace(/\/+$/, '').endsWith('/api/projects/public-asset')
    );
  } catch {
    return false;
  }
};

/**
 * Load a public mirrored image via CORS fetch and a blob URL so the browser never applies
 * cross-origin &lt;img&gt; ORB to the worker response (Puter/proxies may not satisfy ORB sniffing).
 * On failure returns null (check devtools / DEV console for parsed worker `error` and `code`).
 */
export async function fetchPublicProjectAssetBlob(
  url: string
): Promise<Blob | null> {
  if (!isPublicProjectAssetUrl(url)) {
    return null;
  }
  try {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
    if (!res.ok) {
      let message: string | undefined;
      let code: string | undefined;
      try {
        const ct = res.headers.get('content-type') ?? '';
        if (ct.includes('application/json')) {
          const j = (await res.json()) as { error?: string; code?: string };
          message = typeof j.error === 'string' ? j.error : undefined;
          code = typeof j.code === 'string' ? j.code : undefined;
        }
      } catch {
        /* ignore malformed error JSON */
      }
      if (import.meta.env.DEV) {
        console.warn(
          '[floor-plan] public-asset:',
          code ?? `http_${res.status}`,
          message ?? res.statusText
        );
      }
      return null;
    }

    const blob = await res.blob();
    const t = blob.type.toLowerCase();
    if (t && !t.startsWith('image/') && t !== 'application/octet-stream') {
      if (import.meta.env.DEV) {
        console.warn(
          '[floor-plan] public-asset: expected image, got',
          t || '(empty type)'
        );
      }
      return null;
    }

    return blob;
  } catch (e) {
    if (import.meta.env.DEV) {
      console.warn('[floor-plan] public-asset: network error', e);
    }
    return null;
  }
}

/** Extract `projects/...` path from a legacy `*.puter.site` URL if present. */
export const hostedUrlToFsPath = (url: string): string | null => {
  try {
    const u = new URL(url);
    if (!u.hostname.endsWith(HOSTING_DOMAIN_SUFFIX.slice(1))) {
      return null;
    }
    const path = u.pathname.replace(/^\//, '').split('?')[0];
    return path.startsWith('projects/') ? path : null;
  } catch {
    return null;
  }
};

/** Puter-hosted files can be overwritten at the same path; `v` tracks project/KV
 *  updates. Optional `reloadBust` (e.g. one `Date.now()` per page load) forces a
 *  distinct URL after refresh so the browser does not reuse a stale cached image. */
export const hostedImageDisplayUrl = (
  url: string | null | undefined,
  cacheVersion?: number | null,
  reloadBust?: number | null
): string | undefined => {
  if (!url) {
    return undefined;
  }
  if (!isHostedUrl(url)) {
    return url;
  }
  if (cacheVersion == null && reloadBust == null) {
    return url;
  }
  try {
    const u = new URL(url);
    if (cacheVersion != null) {
      u.searchParams.set('v', String(cacheVersion));
    }
    if (reloadBust != null) {
      u.searchParams.set('r', String(reloadBust));
    }
    return u.toString();
  } catch {
    return url;
  }
};

/** Warm the browser image cache for stable Puter URLs (no-op for data URLs). */
export const primeImageCache = (url: string | null | undefined): void => {
  if (!url || url.startsWith('data:') || !isHostedUrl(url)) {
    return;
  }
  if (isUserCloudImageRef(url)) {
    return;
  }
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
};

export const createHostingSlug = () =>
  `floorplan-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;

const normalizeHost = (subdomain: string) =>
  subdomain.endsWith(HOSTING_DOMAIN_SUFFIX) ? subdomain : (
    `${subdomain}${HOSTING_DOMAIN_SUFFIX}`
  );

export const getHostedUrl = (
  hosting: { subdomain: string },
  filePath: string
): string | null => {
  if (!hosting?.subdomain) {
    return null;
  }
  const host = normalizeHost(hosting.subdomain);
  return `https://${host}/${filePath}`;
};

export const getImageExtension = (contentType: string, url: string): string => {
  const type = (contentType || '').toLowerCase();
  const typeMatch = type.match(/image\/(png|jpe?g|webp|gif|svg\+xml|svg)/);
  if (typeMatch?.[1]) {
    const ext = typeMatch[1].toLowerCase();
    return (
      ext === 'jpeg' || ext === 'jpg' ? 'jpg'
      : ext === 'svg+xml' ? 'svg'
      : ext
    );
  }

  const dataMatch = url.match(/^data:image\/([a-z0-9+.-]+);/i);
  if (dataMatch?.[1]) {
    const ext = dataMatch[1].toLowerCase();
    return ext === 'jpeg' ? 'jpg' : ext;
  }

  const extMatch = url.match(/\.([a-z0-9]+)(?:$|[?#])/i);
  if (extMatch?.[1]) {
    return extMatch[1].toLowerCase();
  }

  return 'png';
};

export const dataUrlToBlob = (
  dataUrl: string
): { blob: Blob; contentType: string } | null => {
  try {
    const match = dataUrl.match(/^data:([^;]+)?(;base64)?,([\s\S]*)$/i);
    if (!match) {
      return null;
    }
    const contentType = match[1] || '';
    const isBase64 = !!match[2];
    const data = match[3] || '';
    const raw =
      isBase64 ? atob(data.replace(/\s/g, '')) : decodeURIComponent(data);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) {
      bytes[i] = raw.charCodeAt(i);
    }
    return { blob: new Blob([bytes], { type: contentType }), contentType };
  } catch {
    return null;
  }
};

export const fetchBlobFromUrl = async (
  url: string
): Promise<{ blob: Blob; contentType: string } | null> => {
  if (url.startsWith('data:')) {
    return dataUrlToBlob(url);
  }

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error('Failed to fetch image');
    }
    return {
      blob: await response.blob(),
      contentType: response.headers.get('content-type') || '',
    };
  } catch {
    return null;
  }
};

export const imageUrlToPngBlob = async (url: string): Promise<Blob | null> => {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    if (isPublicProjectAssetUrl(url)) {
      const blob = await fetchPublicProjectAssetBlob(url);
      if (!blob) {
        return null;
      }
      const bitmap = await createImageBitmap(blob);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return null;
        }
        ctx.drawImage(bitmap, 0, 0);
        return await new Promise<Blob | null>((resolve) => {
          canvas.toBlob((result) => resolve(result), 'image/png');
        });
      } finally {
        bitmap.close();
      }
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';

    const loaded = await new Promise<HTMLImageElement>((resolve, reject) => {
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = url;
    });

    const width = loaded.naturalWidth || loaded.width;
    const height = loaded.naturalHeight || loaded.height;
    if (!width || !height) {
      return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }

    ctx.drawImage(loaded, 0, 0, width, height);

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/png');
    });
  } catch {
    return null;
  }
};

const triggerBlobDownload = (blob: Blob, filename: string): void => {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
};

export const exportImageToFile = async (
  url: string,
  filename: string
): Promise<boolean> => {
  const blob =
    (await imageUrlToPngBlob(url)) ??
    (await fetchBlobFromUrl(url))?.blob ??
    null;

  if (!blob) {
    return false;
  }

  if (
    typeof window !== 'undefined' &&
    'showSaveFilePicker' in window &&
    typeof window.showSaveFilePicker === 'function'
  ) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [
          {
            description: 'PNG Image',
            accept: { 'image/png': ['.png'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return true;
      }
    }
  }

  triggerBlobDownload(blob, filename);
  return true;
};

/** Ease-out cubic — steady motion that slows near the end (no ease-in-out flat middle). */
const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;

/**
 * Scrolls to an element slightly slower than native smooth scroll.
 * Temporarily disables `scroll-behavior: smooth` on `<html>` to avoid fighting the animation.
 */
export const smoothScrollToElement = (element: HTMLElement): (() => void) => {
  if (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    element.scrollIntoView({ block: 'start', behavior: 'instant' });
    return () => {};
  }

  const startY = window.scrollY;
  const rect = element.getBoundingClientRect();
  const maxY = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight
  );
  const targetY = Math.min(maxY, Math.max(0, startY + rect.top));
  const distance = Math.abs(targetY - startY);

  if (distance < 2) {
    return () => {};
  }

  const duration = Math.min(950, Math.max(700, distance * 0.72));
  const html = document.documentElement;
  const prevScrollBehavior = html.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';

  let rafId = 0;
  let startTime: number | null = null;

  const finish = () => {
    html.style.scrollBehavior = prevScrollBehavior;
  };

  const step = (timestamp: number) => {
    if (startTime === null) {
      startTime = timestamp;
    }
    const progress = Math.min((timestamp - startTime) / duration, 1);
    window.scrollTo(0, startY + (targetY - startY) * easeOutCubic(progress));
    if (progress < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      finish();
    }
  };

  rafId = requestAnimationFrame(step);

  return () => {
    cancelAnimationFrame(rafId);
    finish();
  };
};
