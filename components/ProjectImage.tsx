import { useEffect, useRef, useState } from 'react';

import { FEATURES } from '../lib/features';
import { fetchUserCloudImageBlob } from '../lib/puter.action';
import {
  buildPublicProjectAssetUrl,
  fetchPublicProjectAssetBlob,
  hostedImageDisplayUrl,
  isHostedUrl,
  isPublicProjectAssetUrl,
  isUserCloudImageRef,
  projectIsPublic,
} from '../lib/utils';

type ProjectImageProps = {
  /** `sourceImage` / `renderedImage` from KV (path, data URL, http URL, or legacy hosted). */
  stored: string | null | undefined;
  alt: string;
  className?: string;
  cacheVersion?: number | null;
  decoding?: 'async' | 'auto' | 'sync';
  loading?: 'lazy' | 'eager';
  isPublic?: boolean;
  publicShareToken?: string | null;
  /** Required when using `publicShareToken` for a `projects/...` ref. */
  publicFile?: 'source' | 'rendered';
};

/**
 * Resolves private `projects/...` refs via the authenticated worker; passes through http/data URLs.
 * Public worker URLs are always fetched as blobs first to avoid cross-origin &lt;img&gt; ORB.
 */
export function ProjectImage({
  stored,
  alt,
  className,
  cacheVersion,
  decoding = 'async',
  loading = 'lazy',
  isPublic,
  publicShareToken,
  publicFile,
}: ProjectImageProps) {
  const blobRef = useRef<string | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [passthroughSrc, setPassthroughSrc] = useState<string | null>(null);

  useEffect(() => {
    setPassthroughSrc(null);
    setObjectUrl(null);

    if (blobRef.current) {
      URL.revokeObjectURL(blobRef.current);
      blobRef.current = null;
    }

    if (!stored) {
      return;
    }

    if (FEATURES.sharing) {
      const pubFromToken =
        (
          publicShareToken &&
          publicFile &&
          isUserCloudImageRef(stored) &&
          projectIsPublic(isPublic)
        ) ?
          buildPublicProjectAssetUrl(publicShareToken, publicFile)
        : null;

      const publicFetchUrl =
        pubFromToken ?? (isPublicProjectAssetUrl(stored) ? stored : null);

      if (publicFetchUrl) {
        let cancelled = false;

        void (async () => {
          const blob = await fetchPublicProjectAssetBlob(publicFetchUrl);
          if (cancelled || !blob) {
            return;
          }
          const u = URL.createObjectURL(blob);
          blobRef.current = u;
          setObjectUrl(u);
        })();

        return () => {
          cancelled = true;
          if (blobRef.current) {
            URL.revokeObjectURL(blobRef.current);
            blobRef.current = null;
          }
        };
      }
    }

    if (!isUserCloudImageRef(stored)) {
      const src =
        isHostedUrl(stored) ?
          (hostedImageDisplayUrl(stored, cacheVersion, undefined) ?? stored)
        : stored;
      setPassthroughSrc(src);
      return;
    }

    let cancelled = false;

    void (async () => {
      const blob = await fetchUserCloudImageBlob(stored);
      if (cancelled || !blob) {
        return;
      }
      const u = URL.createObjectURL(blob);
      blobRef.current = u;
      setObjectUrl(u);
    })();

    return () => {
      cancelled = true;
      if (blobRef.current) {
        URL.revokeObjectURL(blobRef.current);
        blobRef.current = null;
      }
    };
  }, [stored, isPublic, publicShareToken, publicFile, cacheVersion]);

  if (!stored) {
    return null;
  }

  if (objectUrl) {
    return (
      <img
        alt={alt}
        className={className}
        decoding={decoding}
        loading={loading}
        src={objectUrl}
      />
    );
  }

  if (passthroughSrc) {
    return (
      <img
        alt={alt}
        className={className}
        decoding={decoding}
        loading={loading}
        src={passthroughSrc}
      />
    );
  }

  return null;
}
