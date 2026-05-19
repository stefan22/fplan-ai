import {
  Box,
  ChevronDown,
  CircleUser,
  Download,
  Maximize2,
  RefreshCcw,
  Share2,
  X,
} from 'lucide-react';
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  ReactCompareSlider,
  ReactCompareSliderHandle,
  ReactCompareSliderImage,
} from 'react-compare-slider';
import { createPortal } from 'react-dom';
import {
  Link,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router';

import Button from '../../components/ui/Button';
import { generate3DView } from '../../lib/ai.action';
import { createProject, getProjectById } from '../../lib/puter.action';
import {
  exportImageToFile,
  hostedImageDisplayUrl,
  isHostedUrl,
  primeImageCache,
} from '../../lib/utils';

const compareSliderImageStyle: CSSProperties = {
  objectFit: 'contain',
  objectPosition: 'center center',
  boxSizing: 'border-box',
  width: 'auto',
  height: 'auto',
  maxWidth: '100%',
  maxHeight: '100%',
  display: 'block',
};

const parseResidenceTitle = (
  title: string
): { label: string; number: string | null } => {
  const match = title.match(/^Residence\s+(.+)$/i);
  if (!match) {
    return { label: title, number: null };
  }
  return { label: 'Residence', number: match[1] };
};

const compareSliderHandleCompact = (
  <ReactCompareSliderHandle
    buttonStyle={{
      width: '2rem',
      height: '2rem',
      minWidth: '2rem',
      minHeight: '2rem',
    }}
    linesStyle={{
      flexGrow: 0,
      width: 2,
      height: 'min(52dvh, 22rem)',
      maxHeight: 'min(90%, 22rem)',
      alignSelf: 'center',
    }}
  />
);

const compareSliderHandleLightbox = (
  <ReactCompareSliderHandle
    style={{
      /* place-items on the handle only affects cross-axis in column flex;
         this vertically centers the line / button / line stack in the popup. */
      justifyContent: 'center',
    }}
    buttonStyle={{
      /* Default arrows are 0.85rem each + gap; 2.25rem was too tight and threw off centering */
      width: '2.75rem',
      height: '2.75rem',
      minWidth: '2.75rem',
      minHeight: '2.75rem',
      display: 'grid',
      gridAutoFlow: 'column',
      gap: '0.28rem',
      placeContent: 'center',
      placeItems: 'center',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 0,
      boxSizing: 'border-box',
    }}
    linesStyle={{
      flexGrow: 1,
      flexBasis: 0,
      minHeight: 0,
      width: 2,
      height: 'auto',
    }}
  />
);

function VisualizerMobileMenuIcon({ open }: { open: boolean }) {
  return (
    <div
      className="flex h-5 w-6 flex-col items-end justify-between"
      aria-hidden>
      <span
        className={`h-0.5 bg-current transition-all duration-300 ${
          open ? 'w-6 translate-y-2.5 rotate-45' : 'w-6'
        }`}
      />
      <span
        className={`h-0.5 bg-current transition-all duration-200 ${
          open ? 'opacity-0' : 'w-4'
        }`}
      />
      <span
        className={`h-0.5 bg-current transition-all duration-300 ${
          open ? 'w-6 -translate-y-2 -rotate-45' : 'w-5'
        }`}
      />
    </div>
  );
}

const loadImageDimensions = (src: string): Promise<{ w: number; h: number }> =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () =>
      resolve({
        w: img.naturalWidth || 0,
        h: img.naturalHeight || 0,
      });
    img.onerror = () => resolve({ w: 0, h: 0 });
    img.src = src;
  });

/** Fit within viewport, at least slightly larger than the inline compare area. */
const computeLightboxFrame = (
  naturalW: number,
  naturalH: number,
  maxW: number,
  maxH: number,
  inlineW: number,
  inlineH: number
): { width: number; height: number } => {
  const safeIw = Math.max(1, inlineW);
  const safeIh = Math.max(1, inlineH);

  if (naturalW <= 0 || naturalH <= 0) {
    const ar = safeIw / safeIh;
    let w = Math.min(maxW, safeIw * 1.15);
    let h = w / ar;
    if (h > maxH) {
      h = maxH;
      w = h * ar;
    }
    return { width: Math.round(w), height: Math.round(h) };
  }

  let s = Math.min(maxW / naturalW, maxH / naturalH);
  let w = naturalW * s;
  let h = naturalH * s;
  const minW = safeIw * 1.06;
  const minH = safeIh * 1.06;

  if (w < minW || h < minH) {
    const grow = Math.max(
      minW / Math.max(w, 1e-6),
      minH / Math.max(h, 1e-6),
      1
    );
    s = Math.min(s * grow, Math.min(maxW / naturalW, maxH / naturalH));
    w = naturalW * s;
    h = naturalH * s;
  }

  return {
    width: Math.round(Math.max(1, w)),
    height: Math.round(Math.max(1, h)),
  };
};

const GenerationId = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { userId, isSignedIn, userName, signIn, signOut } =
    useOutletContext<AuthContext>();

  const locationState = location.state as GenerateLocationState | null;

  const hasInitialGenerated = useRef(false);

  const [project, setProject] = useState<DesignItem | null>(() => {
    if (locationState?.initialImage && id) {
      return {
        id,
        name: locationState.name ?? `Residence ${id}`,
        sourceImage: locationState.initialImage,
        renderedImage: locationState.initialRender ?? undefined,
        timestamp: Date.now(),
      } as DesignItem;
    }
    return null;
  });

  /** Must stay true until the first `getProjectById` for this id settles, so we never
   *  auto-generate before learning whether the server already has `renderedImage`
   *  (avoids redundant AI runs on refresh). */
  const [isProjectLoading, setIsProjectLoading] = useState(() => Boolean(id));

  const [isProcessing, setIsProcessing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [currentImage, setCurrentImage] = useState<string | null>(
    locationState?.initialRender ?? null
  );

  const handleExport = async () => {
    const exportImage = currentImage || project?.renderedImage;
    if (!exportImage || isExporting) {
      return;
    }

    setIsExporting(true);
    try {
      const saved = await exportImageToFile(
        exportImage,
        `floorplan-${id || 'design'}.png`
      );
      if (!saved) {
        console.error('Export failed: could not read image data');
      }
    } finally {
      setIsExporting(false);
    }
  };

  const runGeneration = async (item: DesignItem) => {
    if (!id || !item.sourceImage) {
      return;
    }

    try {
      setIsProcessing(true);
      const result = await generate3DView({ sourceImage: item.sourceImage });

      if (result.renderedImage) {
        setCurrentImage(result.renderedImage);

        const updatedItem = {
          ...item,
          renderedImage: result.renderedImage,
          renderedPath: result.renderedPath,
          timestamp: Date.now(),
          ownerId: item.ownerId ?? userId ?? null,
          isPublic: item.isPublic ?? false,
        };

        const saved = await createProject({
          item: updatedItem,
          visibility: 'private',
        });

        if (saved) {
          setProject(saved);
          setCurrentImage(saved.renderedImage || result.renderedImage);
          primeImageCache(saved.sourceImage);
          primeImageCache(saved.renderedImage);
        }
      }
    } catch (error) {
      console.error('Generation failed: ', error);
    } finally {
      setIsProcessing(false);
    }
  };

  useEffect(() => {
    let isMounted = true;

    const loadProject = async () => {
      if (!id) {
        setIsProjectLoading(false);
        return;
      }

      setIsProjectLoading(true);

      const fetchedProject = await getProjectById({ id });

      if (!isMounted) {
        return;
      }

      if (fetchedProject) {
        setProject(fetchedProject);
        setCurrentImage(fetchedProject.renderedImage ?? null);
        primeImageCache(fetchedProject.sourceImage);
        primeImageCache(fetchedProject.renderedImage);
        hasInitialGenerated.current = false;
      }
      setIsProjectLoading(false);
    };

    loadProject();

    return () => {
      isMounted = false;
    };
  }, [id]);

  useEffect(() => {
    if (
      isProjectLoading ||
      hasInitialGenerated.current ||
      !project?.sourceImage
    ) {
      return;
    }

    if (project.renderedImage) {
      setCurrentImage(project.renderedImage);
      hasInitialGenerated.current = true;
      return;
    }

    hasInitialGenerated.current = true;
    void runGeneration(project);
  }, [project, isProjectLoading]);

  const [displayReloadNonce] = useState(() => Date.now());

  const cacheVersion = project?.timestamp;
  const sourceDisplay = hostedImageDisplayUrl(
    project?.sourceImage,
    isHostedUrl(project?.sourceImage) ? cacheVersion : undefined,
    isHostedUrl(project?.sourceImage) ? displayReloadNonce : undefined
  );
  const afterSrc = currentImage || project?.renderedImage || null;
  const afterDisplay = hostedImageDisplayUrl(
    afterSrc ?? undefined,
    afterSrc && isHostedUrl(afterSrc) ? cacheVersion : undefined,
    afterSrc && isHostedUrl(afterSrc) ? displayReloadNonce : undefined
  );
  const compareBeforeSrc = sourceDisplay ?? project?.sourceImage ?? '';
  const compareAfterSrc =
    afterDisplay || afterSrc || project?.renderedImage || '';

  const compareRef = useRef<HTMLDivElement>(null);
  const splitRef = useRef<HTMLDivElement>(null);
  const [splitInView, setSplitInView] = useState(false);
  const [compareInView, setCompareInView] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileMenuHasOpened, setMobileMenuHasOpened] = useState(false);

  const showScrollHintFooter = compareInView && !splitInView;

  const mobileRow = (open: boolean, delayClass: string, extra?: string) => {
    const base = `block w-full border-b border-zinc-200/80 pb-1.5 pt-2 text-right text-sm font-semibold leading-snug text-zinc-900 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40 ${extra ?? ''}`;
    if (open) {
      return `${base} translate-y-0 opacity-100 transition-all duration-300 ${delayClass}`;
    }
    if (mobileMenuHasOpened) {
      return `${base} translate-y-0 opacity-100 transition-none`;
    }
    return `${base} translate-y-3 opacity-0 transition-none`;
  };

  const signedInLabel = userName ? `Signed in as ${userName}` : 'Signed in';

  const closeMobile = () => setMobileOpen(false);

  useEffect(() => {
    const compareEl = compareRef.current;
    const splitEl = splitRef.current;
    if (!compareEl || !splitEl) {
      return;
    }

    const opts: IntersectionObserverInit = {
      root: null,
      threshold: 0,
      rootMargin: '0px',
    };

    const obsCompare = new IntersectionObserver(([e]) => {
      setCompareInView(e.isIntersecting);
    }, opts);

    const obsSplit = new IntersectionObserver(([e]) => {
      setSplitInView(e.isIntersecting);
    }, opts);

    obsCompare.observe(compareEl);
    obsSplit.observe(splitEl);

    return () => {
      obsCompare.disconnect();
      obsSplit.disconnect();
    };
  }, [project, compareAfterSrc]);

  useEffect(() => {
    if (mobileOpen) {
      setMobileMenuHasOpened(true);
    }
  }, [mobileOpen]);

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const [compareLightboxOpen, setCompareLightboxOpen] = useState(false);
  const [compareLightboxVisible, setCompareLightboxVisible] = useState(false);
  const compareLightboxVisibleRef = useRef(false);
  compareLightboxVisibleRef.current = compareLightboxVisible;
  const [lightboxFrame, setLightboxFrame] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const compareSliderMountRef = useRef<HTMLDivElement>(null);
  const lightboxNaturalDimsRef = useRef<{ w: number; h: number } | null>(null);

  const openCompareLightbox = () => {
    const mount = compareSliderMountRef.current;
    const ir = mount?.getBoundingClientRect();
    const pad = 16;
    const maxW = window.innerWidth - pad * 2;
    const maxH = window.innerHeight - pad * 2;
    const iw = ir && ir.width > 0 ? ir.width : 360;
    const ih = ir && ir.height > 0 ? ir.height : 240;
    lightboxNaturalDimsRef.current = null;
    setLightboxFrame(computeLightboxFrame(0, 0, maxW, maxH, iw, ih));
    setCompareLightboxVisible(false);
    setCompareLightboxOpen(true);
  };

  const closeCompareLightbox = useCallback(() => {
    if (!compareLightboxVisibleRef.current) {
      setCompareLightboxOpen(false);
      return;
    }
    setCompareLightboxVisible(false);
  }, []);

  useEffect(() => {
    if (!compareLightboxOpen) {
      setCompareLightboxVisible(false);
      return;
    }

    let innerRaf = 0;
    const outerRaf = requestAnimationFrame(() => {
      innerRaf = requestAnimationFrame(() => {
        setCompareLightboxVisible(true);
      });
    });

    return () => {
      cancelAnimationFrame(outerRaf);
      cancelAnimationFrame(innerRaf);
    };
  }, [compareLightboxOpen]);

  useLayoutEffect(() => {
    if (!compareLightboxOpen) {
      lightboxNaturalDimsRef.current = null;
      setLightboxFrame(null);
      return;
    }

    const measureInline = () => {
      const mount = compareSliderMountRef.current;
      const ir = mount?.getBoundingClientRect();
      return {
        inlineW: ir && ir.width > 0 ? ir.width : 360,
        inlineH: ir && ir.height > 0 ? ir.height : 240,
      };
    };

    const maxBox = () => {
      const pad = 16;
      return {
        maxW: window.innerWidth - pad * 2,
        maxH: window.innerHeight - pad * 2,
      };
    };

    const applyFrame = () => {
      const { inlineW, inlineH } = measureInline();
      const { maxW, maxH } = maxBox();
      const nd = lightboxNaturalDimsRef.current;
      setLightboxFrame(
        computeLightboxFrame(
          nd?.w ?? 0,
          nd?.h ?? 0,
          maxW,
          maxH,
          inlineW,
          inlineH
        )
      );
    };

    applyFrame();

    let cancelled = false;

    void (async () => {
      const [a, b] = await Promise.all([
        loadImageDimensions(compareBeforeSrc),
        loadImageDimensions(compareAfterSrc),
      ]);
      if (cancelled) {
        return;
      }
      lightboxNaturalDimsRef.current = {
        w: Math.max(a.w, b.w, 1),
        h: Math.max(a.h, b.h, 1),
      };
      applyFrame();
    })();

    const onResize = () => {
      applyFrame();
    };

    window.addEventListener('resize', onResize);
    return () => {
      cancelled = true;
      lightboxNaturalDimsRef.current = null;
      window.removeEventListener('resize', onResize);
    };
  }, [compareLightboxOpen, compareBeforeSrc, compareAfterSrc]);

  useEffect(() => {
    if (!compareLightboxOpen) {
      return;
    }

    primeImageCache(compareBeforeSrc);
    primeImageCache(compareAfterSrc);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeCompareLightbox();
      }
    };

    const html = document.documentElement;
    const body = document.body;
    const scrollGap = window.innerWidth - html.clientWidth;
    const prev = {
      bodyOverflow: body.style.overflow,
      bodyPaddingRight: body.style.paddingRight,
    };

    if (scrollGap > 0) {
      body.style.paddingRight = `${scrollGap}px`;
    }
    body.style.overflow = 'hidden';

    document.addEventListener('keydown', onKeyDown);

    return () => {
      body.style.overflow = prev.bodyOverflow;
      body.style.paddingRight = prev.bodyPaddingRight;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [
    compareLightboxOpen,
    compareBeforeSrc,
    compareAfterSrc,
    closeCompareLightbox,
  ]);

  useEffect(() => {
    if (!compareLightboxOpen || !id || !project?.sourceImage) {
      return;
    }

    const renderForHost = currentImage || project.renderedImage || null;
    const unhostedSource = !isHostedUrl(project.sourceImage);
    const unhostedRender =
      Boolean(renderForHost) && !isHostedUrl(renderForHost);

    if (!unhostedSource && !unhostedRender) {
      return;
    }

    let cancelled = false;

    void (async () => {
      const item: DesignItem = {
        ...project,
        id,
        renderedImage: renderForHost ?? project.renderedImage,
        timestamp: project.timestamp ?? Date.now(),
        ownerId: project.ownerId ?? userId ?? null,
        isPublic: project.isPublic ?? false,
      };

      const saved = await createProject({
        item,
        visibility: 'private',
      });

      if (cancelled || !saved) {
        return;
      }

      setProject(saved);
      if (saved.renderedImage) {
        setCurrentImage(saved.renderedImage);
      }
      primeImageCache(saved.sourceImage);
      primeImageCache(saved.renderedImage);
    })();

    return () => {
      cancelled = true;
    };
  }, [compareLightboxOpen, id, project, currentImage, userId]);

  const projectTitle = project?.name || `Residence ${id}`;
  const { label: projectLabel, number: projectNumber } =
    parseResidenceTitle(projectTitle);

  return (
    <div className="visualizer">
      <div className="viz-topbar-wrap">
        <nav className="topbar not-prose">
          <Link to="/" className="brand" onClick={closeMobile}>
            <Box className="logo" />

            <span className="name">FLOOR-PLAN</span>
          </Link>

          <div className="topbar-actions">
            {isSignedIn ?
              <>
                <Link
                  to="/dashboard"
                  className="btn btn--ghost mx-2 leading-none btn--sm nav-action-link hidden md:inline-flex">
                  Dashboard
                </Link>

                <span
                  className="nav-user-pill mx-1 max-h-8 leading-none"
                  aria-label={signedInLabel}
                  title={userName ?? signedInLabel}>
                  <CircleUser className="nav-user-icon" aria-hidden />
                </span>
              </>
            : null}
            <button
              type="button"
              className="-m-0.5 rounded-lg p-2 text-zinc-600 transition-colors hover:bg-zinc-100 md:hidden"
              onClick={() => setMobileOpen((o) => !o)}
              aria-expanded={mobileOpen}
              aria-controls="visualizer-mobile-menu"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}>
              <VisualizerMobileMenuIcon open={mobileOpen} />
            </button>
          </div>
        </nav>

        <div
          id="visualizer-mobile-menu"
          className={`absolute top-full right-0 left-0 z-90 bg-background/98 shadow-xl backdrop-blur-sm md:hidden ${
            mobileOpen ?
              'pointer-events-auto border-b border-zinc-100'
            : 'pointer-events-none border-b-0'
          }`}>
          <div
            className={`grid w-full overflow-hidden transition-[grid-template-rows] duration-520 ease-in-out motion-reduce:transition-none ${
              mobileOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
            }`}>
            <div className="min-h-0">
              <nav
                className="not-prose mx-auto flex w-full max-w-7xl flex-col gap-1 px-4 pt-4 pb-5 text-right sm:px-6"
                aria-label="Mobile editor actions">
                {isSignedIn ?
                  <Link
                    to="/dashboard"
                    className={mobileRow(mobileOpen, 'delay-150')}
                    onClick={closeMobile}>
                    Dashboard
                  </Link>
                : null}
                <button
                  type="button"
                  className={mobileRow(
                    mobileOpen,
                    isSignedIn ? 'delay-200' : 'delay-150',
                    'cursor-pointer text-right'
                  )}
                  disabled={!currentImage || isExporting}
                  onClick={() => {
                    closeMobile();
                    void handleExport();
                  }}>
                  Export file to your computer
                </button>
                <button
                  type="button"
                  className={mobileRow(
                    mobileOpen,
                    isSignedIn ? 'delay-300' : 'delay-200',
                    'cursor-pointer text-right'
                  )}
                  onClick={closeMobile}>
                  Share file with a friend
                </button>
              </nav>
            </div>
          </div>
        </div>
      </div>

      <section className="content">
        <div className="panel workspace">
          <div className="panel-header workspace-header">
            <div className="workspace-header-top">
              <div className="workspace-header-bar">
                <div className="panel-meta workspace-header-meta">
                  <p className="sr-only">Project</p>
                  <div className="workspace-header-title-row">
                    <h2 className="!m-0 p-0 leading-none">
                      {projectNumber != null ?
                        <>
                          <span className="workspace-project-label">
                            {projectLabel}
                          </span>
                          <span className="workspace-project-colon" aria-hidden>
                            :
                          </span>
                          <span className="workspace-project-number">
                            {projectNumber}
                          </span>
                        </>
                      : projectLabel}
                    </h2>
                  </div>
                  <p className="note sr-only">
                    Images are saved to your Puter hosting
                  </p>
                </div>

                <div className="panel-actions workspace-header-actions">
                  <Button
                    size="md"
                    onClick={() => void handleExport()}
                    className="export text-xs cursor-pointer py-4"
                    disabled={!currentImage || isExporting}>
                    <Download className="mr-1 size-3 shrink-0" /> Export
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {}}
                    className="share cursor-pointer text-xs ml-3 py-4">
                    <Share2 className="mr-1 size-3 shrink-0" />
                    Share
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <div ref={compareRef} className="workspace-compare">
            <div className="compare-stage">
              {project?.sourceImage && compareAfterSrc ?
                <div
                  ref={compareSliderMountRef}
                  className="compare-slider-mount">
                  <button
                    type="button"
                    className="compare-enlarge-btn"
                    aria-label="Open enlarged before and after comparison"
                    onClick={openCompareLightbox}>
                    <Maximize2 className="size-4" aria-hidden />
                  </button>
                  <ReactCompareSlider
                    defaultValue={50}
                    onlyHandleDraggable={false}
                    handle={compareSliderHandleCompact}
                    style={{
                      width: '100%',
                      height: '100%',
                      maxHeight: '100%',
                      boxSizing: 'border-box',
                    }}
                    itemOne={
                      <ReactCompareSliderImage
                        src={compareBeforeSrc}
                        alt="before"
                        className="compare-img"
                        decoding="async"
                        loading="eager"
                        style={compareSliderImageStyle}
                      />
                    }
                    itemTwo={
                      <ReactCompareSliderImage
                        src={compareAfterSrc}
                        alt="after"
                        className="compare-img"
                        decoding="async"
                        loading="eager"
                        style={compareSliderImageStyle}
                      />
                    }
                  />
                </div>
              : <div className="compare-fallback">
                  {project?.sourceImage && (
                    <img
                      src={compareBeforeSrc}
                      alt="Before"
                      className="compare-img"
                      decoding="async"
                    />
                  )}
                </div>
              }
            </div>
          </div>
        </div>

        <div
          ref={splitRef}
          className={`workspace-split ${isProcessing ? 'is-processing' : ''}`}
          role="region"
          aria-label="Side-by-side originals">
          <div className="workspace-pane">
            <div className="workspace-pane-head">
              <span className="workspace-label">Before</span>
              <span className="workspace-sublabel">Floor plan</span>
            </div>
            <div className="workspace-pane-media">
              {sourceDisplay ?
                <img
                  src={sourceDisplay}
                  alt="Floor plan"
                  className="workspace-img"
                  decoding="async"
                  loading="eager"
                />
              : null}
            </div>
          </div>

          <div className="workspace-pane">
            <div className="workspace-pane-head">
              <span className="workspace-label">After</span>
              <span className="workspace-sublabel">AI render</span>
            </div>
            <div className="workspace-pane-media">
              {afterDisplay ?
                <img
                  src={afterDisplay}
                  alt="AI render"
                  className="workspace-img"
                  decoding="async"
                  loading="eager"
                />
              : sourceDisplay ?
                <img
                  src={sourceDisplay}
                  alt="Awaiting render"
                  className="workspace-img workspace-img--await"
                  decoding="async"
                />
              : null}
            </div>
          </div>

          {isProcessing && (
            <div className="workspace-overlay">
              <div className="rendering-card">
                <RefreshCcw className="spinner" />
                <span className="title">Rendering...</span>
                <span className="subtitle">
                  Generating your 3D visualization
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      <footer
        className={`workspace-sticky-footer transition-[opacity,transform] duration-200 ease-out ${
          showScrollHintFooter ?
            'translate-y-0 opacity-100'
          : 'pointer-events-none translate-y-full opacity-0'
        }`}
        aria-hidden={!showScrollHintFooter}
        aria-label="Scroll for side-by-side originals">
        <div
          className={`workspace-sticky-footer-inner ${showScrollHintFooter ? 'pointer-events-auto' : 'pointer-events-none'}`}>
          <div className="workspace-scroll-hint">
            <ChevronDown className="hint-chevron" aria-hidden />
            <span className="footer-hint-label">Before and after</span>
          </div>
        </div>
      </footer>

      {typeof document !== 'undefined' &&
        compareLightboxOpen &&
        lightboxFrame &&
        compareBeforeSrc &&
        compareAfterSrc &&
        createPortal(
          <div
            className={`compare-lightbox${compareLightboxVisible ? ' compare-lightbox--visible' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="compare-lightbox-heading">
            <div
              className="compare-lightbox__backdrop"
              aria-hidden
              onClick={closeCompareLightbox}
            />
            <div
              className="compare-lightbox__panel"
              style={{
                width: lightboxFrame.width,
                height: lightboxFrame.height,
              }}
              onTransitionEnd={(e) => {
                if (e.target !== e.currentTarget) {
                  return;
                }
                if (e.propertyName !== 'transform') {
                  return;
                }
                if (!compareLightboxVisibleRef.current) {
                  setCompareLightboxOpen(false);
                }
              }}>
              <h2 id="compare-lightbox-heading" className="sr-only">
                Before and after
              </h2>
              <button
                type="button"
                className="compare-lightbox__close"
                aria-label="Close enlarged comparison"
                onClick={closeCompareLightbox}>
                <X className="size-5" aria-hidden />
              </button>
              <div className="compare-lightbox__body">
                <ReactCompareSlider
                  key="compare-lightbox-slider"
                  defaultValue={50}
                  onlyHandleDraggable={false}
                  handle={compareSliderHandleLightbox}
                  className="compare-lightbox__slider"
                  style={{
                    width: '100%',
                    height: '100%',
                    maxHeight: '100%',
                    boxSizing: 'border-box',
                  }}
                  itemOne={
                    <ReactCompareSliderImage
                      src={compareBeforeSrc}
                      alt="before"
                      className="compare-img"
                      decoding="async"
                      loading="eager"
                      style={compareSliderImageStyle}
                    />
                  }
                  itemTwo={
                    <ReactCompareSliderImage
                      src={compareAfterSrc}
                      alt="after"
                      className="compare-img"
                      decoding="async"
                      loading="eager"
                      style={compareSliderImageStyle}
                    />
                  }
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default GenerationId;
