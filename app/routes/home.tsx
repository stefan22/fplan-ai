import { ArrowRight, ArrowUpRight, Clock, Layers } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router';

import Navbar from '../../components/Navbar';
import { ProjectImage } from '../../components/ProjectImage';
import Upload from '../../components/Upload';
import { FEATURES } from '../../lib/features';
import {
  createProject,
  fetchPublicGalleryItems,
  getProjects,
} from '../../lib/puter.action';
import {
  buildPublicProjectAssetUrl,
  smoothScrollToElement,
} from '../../lib/utils';
import type { Route } from './+types/home';

export function meta({}: Route.MetaArgs) {
  return [
    { title: 'Floor Plan' },
    {
      name: 'description',
      content: 'Build Beautiful Spaces You Can See. In Seconds. Free.',
    },
  ];
}

export default function Home() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isSignedIn, signIn } = useOutletContext<AuthContext>();
  const [galleryItems, setGalleryItems] = useState<PublicGalleryItem[]>([]);
  const [projects, setProjects] = useState<DesignItem[]>([]);
  const isCreatingProjectRef = useRef(false);
  const uploadRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const subheadingRef = useRef<HTMLParagraphElement>(null);
  const scrollAnimCancelRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void (async () => {
      const heading = headingRef.current;
      const subheading = subheadingRef.current;

      if (!heading || !subheading) {
        return;
      }

      const [gsapModule, splitTextModule] = await Promise.all([
        import('gsap'),
        import('gsap/SplitText'),
      ]);

      if (cancelled) {
        return;
      }

      const gsap = gsapModule.default;
      const { SplitText } = splitTextModule;

      gsap.registerPlugin(SplitText);

      const split = new SplitText(heading, { type: 'words' });
      const subheadingSplit = new SplitText(subheading, { type: 'words' });
      const tl = gsap.timeline();

      tl.from(split.words, {
        y: 100,
        autoAlpha: 0,
        stagger: {
          amount: 0.5,
          from: 'random',
        },
      }).from(
        subheadingSplit.words,
        {
          y: 100,
          autoAlpha: 0,
          stagger: {
            amount: 0.85,
            from: 'random',
          },
        },
        '-=1'
      );

      cleanup = () => {
        tl.kill();
        split.revert();
        subheadingSplit.revert();
      };
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  // Scroll to the upload section
  const scrollToUpload = useCallback(() => {
    const el = uploadRef.current;
    if (!el) {
      return;
    }
    scrollAnimCancelRef.current?.();
    scrollAnimCancelRef.current = smoothScrollToElement(el);
  }, []);

  // Fetch the gallery items when the page loads or when the pathname changes
  const loadGallery = useCallback(async () => {
    const items = await fetchPublicGalleryItems();
    setGalleryItems(items);
  }, []);

  // Fetch the projects when the page loads or when the pathname changes
  useEffect(() => {
    if (!FEATURES.sharing) {
      setGalleryItems([]);
      return;
    }
    void loadGallery();
  }, [loadGallery, location.pathname]);

  // Fetch the projects when the page loads or when the pathname changes
  useEffect(() => {
    if (!FEATURES.sharing || location.pathname !== '/') {
      return;
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadGallery();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [loadGallery, location.pathname]);

  useEffect(() => {
    if (!isSignedIn) {
      setProjects([]);
      return;
    }

    void (async () => {
      const items = await getProjects();
      setProjects(items);
    })();
  }, [isSignedIn, location.pathname]);

  // If the user is already on the home page, scroll to the upload section
  const handleUploadComplete = async (base64Image: string) => {
    if (isCreatingProjectRef.current) {
      return;
    }
    isCreatingProjectRef.current = true;

    const newId = Date.now().toString();
    const name = `Residence ${newId}`;

    navigate(`/generation/${newId}`, {
      state: {
        initialImage: base64Image,
        initialRender: null,
        name,
      },
    });

    try {
      const newItem = {
        id: newId,
        name,
        sourceImage: base64Image,
        renderedImage: undefined,
        timestamp: Date.now(),
      };

      const saved = await createProject({
        item: newItem,
        visibility: 'private',
      });

      if (saved) {
        setProjects((prev) => [saved, ...prev]);
      }
    } catch (error) {
      console.error('Failed to create project:', error);
    } finally {
      isCreatingProjectRef.current = false;
    }
  };

  return (
    <div className="home">
      <Navbar />

      <section className="hero not-prose">
        <div className="announce">
          <div className="dot">
            <div className="pulse"></div>
          </div>

          <p>Introducing FLOOR-PLAN</p>
        </div>

        <h1 ref={headingRef} className="md:text-8xl">
          Build Beautiful Spaces
          <br />
          You Can See.
          <br />
          In Seconds. Free.
        </h1>

        <p ref={subheadingRef} id="subtitle" className="subtitle">
          Turn sketches and uploads into clear visuals—iterate quickly and
          preview renders without a heavyweight workflow.{' '}
        </p>

        <div className="actions">
          {isSignedIn ?
            <a
              href="#upload"
              className="cta"
              onClick={(e) => {
                e.preventDefault();
                scrollToUpload();
              }}>
              Start Building <ArrowRight className="icon" />
            </a>
          : <button
              type="button"
              className="cta"
              onClick={() => {
                void signIn();
              }}>
              Sign in to start building <ArrowRight className="icon" />
            </button>
          }
        </div>

        <div id="upload" ref={uploadRef} className="upload-shell">
          <div className="grid-overlay" />

          <div className="upload-card">
            <div className="upload-head">
              <div className="upload-icon">
                <Layers className="icon" />
              </div>

              <h3 className="font-semibold">Upload your floor plan</h3>
              <p>Supports JPG, PNG, and PDF (single page) up to 50 MB</p>
            </div>

            <Upload onComplete={handleUploadComplete} />
          </div>
        </div>
      </section>

      <section className="projects not-prose">
        <div className="section-inner">
          <div className="section-head">
            <div className="copy">
              <h2>Projects</h2>
              <p className="text font-normal">
                Your saved work appears below when signed in. Community sharing
                is temporarily disabled.{' '}
              </p>
            </div>
          </div>

          <div className="projects-grid">
            <div className="projects-grid-photo">
              <img src={`/images/floorplan1.jpg`} alt="Example floor plan" />
            </div>
            {projects.map(
              ({ id, name, renderedImage, sourceImage, timestamp }) => (
                <div
                  key={id}
                  className="project-card group"
                  onClick={() => navigate(`/generation/${id}`)}>
                  <div className="preview">
                    <img
                      src={renderedImage || sourceImage}
                      alt={name || 'Project'}
                    />

                    <div className="badge">
                      <span>Saved</span>
                    </div>
                  </div>

                  <div className="card-body">
                    <div>
                      <h3>{name}</h3>

                      <div className="meta">
                        <Clock size={12} />
                        <span>
                          {' '}
                          {new Intl.DateTimeFormat('en-GB', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          }).format(new Date(timestamp))}
                        </span>
                      </div>
                    </div>
                    <div className="arrow">
                      <ArrowUpRight size={18} />
                    </div>
                  </div>
                </div>
              )
            )}
            {FEATURES.sharing &&
              galleryItems.map((item) => {
                const thumbUrl =
                  buildPublicProjectAssetUrl(item.token, 'rendered') ??
                  buildPublicProjectAssetUrl(item.token, 'source');
                if (!thumbUrl) {
                  return null;
                }

                const displayTime =
                  item.updatedAt ? Date.parse(item.updatedAt) : Date.now();

                return (
                  <div
                    key={`${item.projectId}-${item.token}`}
                    className="project-card group"
                    onClick={() =>
                      navigate(
                        `/generation/${item.projectId}?public=${encodeURIComponent(item.token)}`
                      )
                    }>
                    <div className="preview">
                      <ProjectImage
                        stored={thumbUrl}
                        alt={item.name || 'Project'}
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    </div>

                    <div className="card-body">
                      <div>
                        <h3>{item.name}</h3>

                        <div className="meta">
                          <Clock size={12} />
                          <span>
                            {' '}
                            {new Intl.DateTimeFormat('en-GB', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            }).format(new Date(displayTime))}
                          </span>
                          <span>Public</span>
                        </div>
                      </div>
                      <div className="arrow">
                        <ArrowUpRight size={18} />
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </section>
    </div>
  );
}
