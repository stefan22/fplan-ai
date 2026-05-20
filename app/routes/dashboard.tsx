import { ArrowUpRight, Clock, ImageIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router';

import Navbar from '../../components/Navbar';
import Button from '../../components/ui/Button';
import { getProjects } from '../../lib/puter.action';
import type { Route } from './+types/dashboard';

export function meta({}: Route.MetaArgs) {
  return [
    { title: 'Saved projects · Floor Plan' },
    {
      name: 'description',
      content: 'Upload a floor plan to generate new 3D renders.',
    },
  ];
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { isSignedIn, signIn } = useOutletContext<AuthContext>();
  const [projects, setProjects] = useState<DesignItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch the projects when the page loads or when the pathname changes
  useEffect(() => {
    if (!isSignedIn) {
      setProjects([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    void (async () => {
      const items = await getProjects();
      if (!cancelled) {
        setProjects(items);
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isSignedIn]);

  return (
    <div className="dashboard not-prose">
      <Navbar />

      <section className="dashboard-main">
        <div className="dashboard-head">
          <h1>Saved images</h1>
          <p>
            Projects stored in your Puter account. Open one to continue in the
            editor.
          </p>
        </div>

        {!isSignedIn ?
          <div className="dashboard-gate">
            <div className="dashboard-gate-icon" aria-hidden>
              <ImageIcon className="size-8 text-primary" />
            </div>
            <h2>Sign in to view your saves</h2>
            <p>
              Log in with Puter to load projects you have already saved to
              hosting.
            </p>
            <Button onClick={() => void signIn()}>Log in with Puter</Button>
          </div>
        : loading ?
          <p className="dashboard-loading">Loading your projects…</p>
        : projects.length === 0 ?
          <div className="dashboard-empty">
            <p>No saved projects yet.</p>
            <p className="dashboard-empty-hint">
              Upload a floor plan from the home page to create your first
              project.
            </p>
            <Button variant="outline" size="sm" onClick={() => navigate('/')}>
              Go to home
            </Button>
          </div>
        : <div className="projects-grid">
            {projects.map(
              ({ id, name, renderedImage, sourceImage, timestamp }) => (
                <div
                  key={id}
                  className="project-card group"
                  role="link"
                  tabIndex={0}
                  onClick={() => navigate(`/generation/${id}`)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate(`/generation/${id}`);
                    }
                  }}>
                  <div className="preview">
                    <img src={renderedImage || sourceImage} alt="" />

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
          </div>
        }
      </section>
    </div>
  );
}
