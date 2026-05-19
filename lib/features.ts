/**
 * [X] Blocker: Run-out of Tokens to Upload more Images and continue Testing with a free account.  :(
 *     An interesting project but I don't have the time to invest in it, and image processing consumes a lot of tokens.'
 *
 * [X] Feature flags
 * Sharing disables Public Gallery, visibility toggles, share 3D Rendered newly created Image email link, and
 * worker mirroring into deployer public folders (see `SHARING_ENABLED` in puter.worker.js).
 */
export const FEATURES = {
  sharing: false,
} as const;

