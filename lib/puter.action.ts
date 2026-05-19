import puter from '@heyputer/puter.js';

import { PUTER_WORKER_URL } from './constants';
import { FEATURES } from './features';
import {
  getOrCreateHostingConfig,
  uploadImageToHosting,
} from './puter.hosting';
import { isHostedUrl, projectIsPublic } from './utils';

/** Required for `puter.workers.exec` POST bodies so runtimes parse JSON in `request.json()`. */
const JSON_REQUEST_HEADERS = {
  'Content-Type': 'application/json',
} as const;

function normalizeProjectRecord(item: DesignItem | null | undefined) {
  if (!item) {
    return item;
  }
  return {
    ...item,
    id: item.id != null ? String(item.id) : item.id,
    isPublic: projectIsPublic(item.isPublic),
  };
}

/** Some Puter / proxy layers wrap the worker JSON body. */
function extractProjectFromVisibilityResponse(raw: unknown): DesignItem | null {
  if (raw == null || typeof raw !== 'object') {
    return null;
  }
  const o = raw as Record<string, unknown>;
  const direct = o.project;
  if (direct && typeof direct === 'object') {
    return direct as DesignItem;
  }
  const data = o.data;
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    const dp = d.project;
    if (dp && typeof dp === 'object') {
      return dp as DesignItem;
    }
  }
  const result = o.result;
  if (result && typeof result === 'object') {
    const r = result as Record<string, unknown>;
    const rp = r.project;
    if (rp && typeof rp === 'object') {
      return rp as DesignItem;
    }
  }
  return null;
}

export const signIn = async () => await puter.auth.signIn();

export const signOut = () => puter.auth.signOut();

/** Uses `isSignedIn()` first so we never call `getUser()` on a cold session (avoids Puter sign-in popup on refresh). */
export const getCurrentUser = async () => {
  try {
    if (!puter.auth.isSignedIn()) {
      return null;
    }
    return await puter.auth.getUser();
  } catch {
    return null;
  }
};

/** Streams a private `projects/...` file from the signed-in user's Puter drive (authenticated worker). */
export async function fetchUserCloudImageBlob(
  path: string
): Promise<Blob | null> {
  if (!PUTER_WORKER_URL || !path.startsWith('projects/')) {
    return null;
  }
  if (!puter.auth.isSignedIn()) {
    return null;
  }

  try {
    const url = `${PUTER_WORKER_URL}/api/projects/asset?path=${encodeURIComponent(path)}`;
    const res = await puter.workers.exec(url, { method: 'GET' });
    if (!res.ok) {
      return null;
    }
    return res.blob();
  } catch {
    return null;
  }
}

export async function readUserCloudImageAsDataUrl(
  path: string
): Promise<string> {
  const blob = await fetchUserCloudImageBlob(path);
  if (!blob) {
    throw new Error('Could not read image from your cloud storage');
  }

  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('read failed'));
    reader.readAsDataURL(blob);
  });
}

export const createProject = async ({
  item,
  visibility = 'private',
}: CreateProjectParams): Promise<DesignItem | null | undefined> => {
  if (!PUTER_WORKER_URL) {
    console.warn('Missing VITE_PUTER_WORKER_URL; skip history fetch;');
    return null;
  }

  const projectId = item.id;

  const hosting = await getOrCreateHostingConfig();

  const hostedSource =
    projectId ?
      await uploadImageToHosting({
        hosting,
        url: item.sourceImage,
        projectId,
        label: 'source',
      })
    : null;

  const hostedRender =
    projectId && item.renderedImage ?
      await uploadImageToHosting({
        hosting,
        url: item.renderedImage,
        projectId,
        label: 'rendered',
      })
    : null;

  const resolvedSource =
    hostedSource?.url ||
    (isHostedUrl(item.sourceImage) ? item.sourceImage : '');

  if (!resolvedSource) {
    console.warn('Failed to host source image, skipping save.');
    return null;
  }

  const resolvedRender =
    hostedRender?.url ? hostedRender.url
    : item.renderedImage && isHostedUrl(item.renderedImage) ? item.renderedImage
    : undefined;

  const {
    sourcePath: _sourcePath,
    renderedPath: _renderedPath,
    publicPath: _publicPath,
    ...rest
  } = item;

  const payload = {
    ...rest,
    sourceImage: resolvedSource,
    renderedImage: resolvedRender,
    isPublic: FEATURES.sharing ? projectIsPublic(item.isPublic) : false,
  };

  if (!FEATURES.sharing) {
    delete (payload as { publicShareToken?: string }).publicShareToken;
  }

  try {
    const response = await puter.workers.exec(
      `${PUTER_WORKER_URL}/api/projects/save`,
      {
        method: 'POST',
        headers: JSON_REQUEST_HEADERS,
        body: JSON.stringify({
          project: payload,
          visibility: FEATURES.sharing ? visibility : 'private',
        }),
      }
    );

    if (!response.ok) {
      console.error('failed to save the project', await response.text());
      return null;
    }

    const data = (await response.json()) as { project?: DesignItem | null };

    return normalizeProjectRecord(data?.project ?? null) ?? null;
  } catch (e) {
    console.log('Failed to save project', e);
    return null;
  }
};

/** Public plan cards for the marketing/
 *  home grid (deployer KV; works signed out).
 * */
export const fetchPublicGalleryItems = async (): Promise<
  PublicGalleryItem[]
> => {
  if (!FEATURES.sharing || !PUTER_WORKER_URL) {
    return [];
  }

  try {
    const res = await fetch(`${PUTER_WORKER_URL}/api/projects/public-gallery`, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
    });

    if (!res.ok) {
      return [];
    }

    const data = (await res.json()) as { items?: PublicGalleryItem[] | null };

    return Array.isArray(data?.items) ? data.items : [];
  } catch (e) {
    console.warn('fetchPublicGalleryItems failed', e);
    return [];
  }
};

/** Read-only snapshot for
 *   `?public=` gallery links (no viewer KV project).
 * */
export async function fetchPublicProjectSnapshot(
  token: string
): Promise<PublicProjectSnapshot | null> {
  if (!FEATURES.sharing || !PUTER_WORKER_URL) {
    return null;
  }
  const trimmed = token.trim();
  if (trimmed.length < 8) {
    return null;
  }

  try {
    const u = new URL(`${PUTER_WORKER_URL}/api/projects/public-view`);
    u.searchParams.set('token', trimmed);
    const res = await fetch(u.toString(), {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
    });

    if (!res.ok) {
      return null;
    }

    const data = (await res.json()) as PublicProjectSnapshot;

    if (
      !data ||
      data.projectId == null ||
      String(data.projectId) === '' ||
      (!data.hasSource && !data.hasRendered)
    ) {
      return null;
    }

    return {
      ...data,
      projectId: String(data.projectId),
    };
  } catch (e) {
    console.warn('fetchPublicProjectSnapshot failed', e);
    return null;
  }
}

export const getProjects = async () => {
  if (!PUTER_WORKER_URL) {
    console.warn('Missing VITE_PUTER_WORKER_URL; skip history fetch;');
    return [];
  }

  if (!puter.auth.isSignedIn()) {
    return [];
  }

  try {
    const response = await puter.workers.exec(
      `${PUTER_WORKER_URL}/api/projects/list`,
      { method: 'GET' }
    );

    if (!response.ok) {
      console.error('Failed to fetch history', await response.text());
      return [];
    }

    const data = (await response.json()) as { projects?: DesignItem[] | null };

    return Array.isArray(data?.projects) ?
        data.projects.map((p) => normalizeProjectRecord(p) as DesignItem)
      : [];
  } catch (e) {
    console.error('Failed to get projects', e);
    return [];
  }
};

export const getProjectById = async ({ id }: { id: string }) => {
  if (!PUTER_WORKER_URL) {
    console.warn('Missing VITE_PUTER_WORKER_URL; skipping project fetch.');
    return null;
  }

  if (!puter.auth.isSignedIn()) {
    return null;
  }

  const url = `${PUTER_WORKER_URL}/api/projects/get?id=${encodeURIComponent(id)}`;

  try {
    const response = await puter.workers.exec(url, { method: 'GET' });

    if (!response.ok) {
      console.error('Failed to fetch project:', await response.text());
      return null;
    }

    const data = (await response.json()) as {
      project?: DesignItem | null;
    };

    return normalizeProjectRecord(data?.project ?? null) ?? null;
  } catch (error) {
    console.error('Failed to fetch project:', error);
    return null;
  }
};

export async function updateProjectVisibility({
  id,
  isPublic,
}: {
  id: string;
  isPublic: boolean;
}): Promise<DesignItem | null> {
  if (!FEATURES.sharing || !PUTER_WORKER_URL || !puter.auth.isSignedIn()) {
    return null;
  }

  try {
    const response = await puter.workers.exec(
      `${PUTER_WORKER_URL}/api/projects/visibility`,
      {
        method: 'POST',
        headers: JSON_REQUEST_HEADERS,
        body: JSON.stringify({
          id: String(id),
          /** `0`/`1` avoids any consumers that mishandle JSON `false`. */
          isPublic: isPublic ? 1 : 0,
        }),
      }
    );

    const text = await response.text();

    if (!response.ok) {
      console.error(
        'updateProjectVisibility failed',
        response.status,
        text || response.statusText
      );
      return null;
    }

    let raw: unknown;
    try {
      raw = text ? JSON.parse(text) : null;
    } catch (parseErr) {
      console.error(
        'updateProjectVisibility: response not JSON',
        text?.slice(0, 500),
        parseErr
      );
      raw = null;
    }

    let normalized =
      normalizeProjectRecord(extractProjectFromVisibilityResponse(raw)) ?? null;

    if (!normalized) {
      normalized =
        normalizeProjectRecord(await getProjectById({ id: String(id) })) ??
        null;
    }

    return normalized;
  } catch (e) {
    console.error('Failed to update project visibility', e);
    return null;
  }
}

/**
 * Remove stale home-page gallery rows /
 *  deployer mirrors for a private project you own.
 * */
export async function scrubDeployerPublicListing({
  id,
}: {
  id: string;
}): Promise<boolean> {
  if (!FEATURES.sharing || !PUTER_WORKER_URL || !puter.auth.isSignedIn()) {
    return false;
  }

  try {
    const response = await puter.workers.exec(
      `${PUTER_WORKER_URL}/api/projects/scrub-deployer-public`,
      {
        method: 'POST',
        headers: JSON_REQUEST_HEADERS,
        body: JSON.stringify({ id: String(id) }),
      }
    );

    if (!response.ok) {
      const t = await response.text();
      console.warn('scrubDeployerPublicListing failed', response.status, t);
      return false;
    }

    return true;
  } catch (e) {
    console.error('scrubDeployerPublicListing', e);
    return false;
  }
}

/**
 * Legacy gallery endpoint — use `updateProjectVisibility`
 *  / project save instead.
 */
export const makeProjectPublic = async (_project: DesignItem) => {
  console.warn('makeProjectPublic: publishing is disabled.');
  return null;
};

/**
 * Sends an email using Puter's email API.
 */
export const sendEmail = async (to: string, subject: string, body: string) => {
  if (!FEATURES.sharing) {
    throw new Error(
      'Sharing is temporarily disabled. Use Export to download your render.'
    );
  }

  try {
    console.log('sendEmail called with:', { to, subject });

    // Check if the user is signed in as some APIs require authentication
    const isSignedIn = puter.auth.isSignedIn();
    if (!isSignedIn) {
      console.warn(
        'User not signed in, attempting to sign in before sending email'
      );
      // Note: puter.auth.signIn() might hang if the browser blocks the popup
      // or if the user is not expecting a popup.
      await puter.auth.signIn();
    }

    // Check if puter.email exists
    // Based on typings, puter.email is NOT a standard public API member.
    // It might be an internal or deprecated API.
    if (
      !puter ||
      !(puter as any).email ||
      typeof (puter as any).email.send !== 'function'
    ) {
      console.error('puter.email.send is not available in this environment');

      // Attempt to use socialShare as a fallback
      if (puter.ui && typeof puter.ui.socialShare === 'function') {
        console.log('Falling back to socialShare');
        // socialShare(url, message) - we'll pass the link as the URL
        // extracting URL from body if possible, or just the whole body
        const urlMatch = body.match(/href="([^"]+)"/);
        const url = urlMatch ? urlMatch[1] : body;
        puter.ui.socialShare(url, subject);
        return { success: true, method: 'socialShare' };
      }

      throw new Error(
        'Email service is not supported in this environment. Please use the "Copy Link" option instead.'
      );
    }

    console.log('Attempting to call puter.email.send...');

    // Add a timeout to prevent indefinite hanging
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error('Email sending timed out after 15 seconds')),
        15000
      )
    );

    const sendPromise = (puter as any).email.send(to, subject, body);

    const result = await Promise.race([sendPromise, timeoutPromise]);
    console.log('puter.email.send result:', result);

    return result;
  } catch (error) {
    console.error('Failed in sendEmail:', error);
    throw error;
  }
};
