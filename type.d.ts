interface AuthState {
  isSignedIn: boolean;
  userName: string | null;
  userId: string | null;
}

interface Material {
  id: string;
  name: string;
  thumbnail: string;
  type: 'color' | 'texture';
  category: 'floor' | 'wall' | 'furniture';
}

interface DesignItem {
  id: string;
  name?: string | null;
  sourceImage: string;
  sourcePath?: string | null;
  renderedImage?: string | null;
  renderedPath?: string | null;
  publicPath?: string | null;
  timestamp: number;
  ownerId?: string | null;
  sharedBy?: string | null;
  sharedAt?: string | null;
  isPublic?: boolean;
  /** Opaque token for `GET .../public-asset` (set when `isPublic` and mirroring succeeded). */
  publicShareToken?: string | null;
  username?: string | null;
}

/** Entry from worker `GET /api/projects/public-gallery` (no auth). */
interface PublicGalleryItem {
  projectId: string;
  token: string;
  name: string;
  ownerUuid: string | null;
  updatedAt: string | null;
}

/** Worker `GET /api/projects/public-view?token=` — read-only snapshot for gallery deep-links. */
interface PublicProjectSnapshot {
  projectId: string;
  name: string;
  updatedAt: string | null;
  hasSource: boolean;
  hasRendered: boolean;
}

interface DesignConfig {
  floor: string;
  walls: string;
  style: string;
}

enum AppStatus {
  IDLE = 'IDLE',
  UPLOADING = 'UPLOADING',
  PROCESSING = 'PROCESSING',
  READY = 'READY',
}

type RenderCompletePayload = {
  renderedImage: string;
  renderedPath?: string;
};

type GenerateLocationState = {
  initialImage?: string;
  initialRender?: string | null;
  ownerId?: string | null;
  name?: string | null;
  sharedBy?: string | null;
};

interface GenerationProps {
  onBack: () => void;
  initialImage: string | null;
  onRenderComplete?: (payload: RenderCompletePayload) => void;
  onShare?: (image: string) => Promise<void> | void;
  onUnshare?: (image: string) => Promise<void> | void;
  projectName?: string;
  projectId?: string;
  initialRender?: string | null;
  isPublic?: boolean;
  sharedBy?: string | null;
  canUnshare?: boolean;
}

interface UploadProps {
  onComplete: (base64File: string) => Promise<boolean | void> | boolean | void;
  className?: string;
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
}

interface CardProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
  action?: React.ReactNode;
}

type AuthContext = {
  isSignedIn: boolean;
  userName: string | null;
  userId: string | null;
  refreshAuth: () => Promise<boolean>;
  signIn: () => Promise<boolean>;
  signOut: () => Promise<boolean>;
};

type AuthRequiredModalProps = {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  title?: string;
  description?: string;
  confirmLabel?: string;
};

type ShareAction = 'share' | 'unshare';
type ShareStatus = 'idle' | 'saving' | 'done';

type HostingConfig = { subdomain: string };
type HostedAsset = { url: string };

interface StoreHostedImageParams {
  hosting: HostingConfig | null;
  url: string;
  projectId: string;
  label: 'source' | 'rendered';
}

interface CreateProjectParams {
  item: DesignItem;
  /** Reserved for future hosting hints; persisted flag is `item.isPublic`. */
  visibility?: 'private' | 'public';
}

interface Generate3DViewParams {
  sourceImage: string;
  projectId?: string | null;
}

declare module 'pdfjs-dist/build/pdf.worker.min.mjs?url' {
  const url: string;
  export default url;
}
