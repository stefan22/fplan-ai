/**
 * [X] Feature flags
 * Sharing disables Public Gallery, visibility toggles, share 3D Rendered newly created Image email link, and
 * worker mirroring into deployer public folders (see `SHARING_ENABLED` in puter.worker.js).
 */
export const FEATURES = {
  sharing: false,
} as const;
