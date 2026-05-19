import { Box, CircleUser } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useOutletContext } from 'react-router';

import Button from './ui/Button';

function MobileMenuIcon({ open }: { open: boolean }) {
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

const Navbar = () => {
  const { isSignedIn, userName, signIn, signOut } =
    useOutletContext<AuthContext>();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileMenuHasOpened, setMobileMenuHasOpened] = useState(false);

  const signedInLabel = userName ? `Signed in as ${userName}` : 'Signed in';
  const mobileRow = (open: boolean, delayClass: string, extra?: string) => {
    const base = `block w-full min-h-9 border-b border-zinc-200/80 pb-1.5 pt-2 text-right text-sm font-semibold leading-snug text-zinc-900 hover:text-primary ${extra ?? ''}`;
    if (open) {
      return `${base} translate-y-0 opacity-100 transition-all duration-300 ${delayClass}`;
    }
    if (mobileMenuHasOpened) {
      return `${base} translate-y-0 opacity-100 transition-none`;
    }
    return `${base} translate-y-3 opacity-0 transition-none`;
  };

  const handleAuthClick = async () => {
    if (isSignedIn) {
      try {
        await signOut();
      } catch (e) {
        console.error(`Puter sign out failed: ${e}`);
      }

      return;
    }

    try {
      await signIn();
    } catch (e) {
      console.error(`Puter sign in failed: ${e}`);
    }
  };

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!isSignedIn) {
      setMobileOpen(false);
      setMobileMenuHasOpened(false);
    }
  }, [isSignedIn]);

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

  const closeMobile = () => setMobileOpen(false);
  const navLinkClass = 'btn btn--ghost btn--sm';

  return (
    <header className="navbar not-prose">
      <div className="relative w-full">
        <nav className="inner">
          <div className="left">
            <Link to="/" className="brand" onClick={closeMobile}>
              <Box className="logo" />
              <span className="font-sans text-lg uppercase tracking-tight text-black">
                FLOOR-PLAN
              </span>
            </Link>
          </div>

          <div className="actions">
            {isSignedIn ?
              <>
                <div className="hidden items-center gap-4 md:flex">
                  <Button
                    size="sm"
                    className="font-semibold bg-gray-50 text-gray-700 btn--outline hover:text-black hover:bg-white">
                    <Link className="text-xs leading-none" to="/dashboard">
                      Dashboard
                    </Link>
                  </Button>

                  <span
                    className="nav-user-pill max-h-[32px] leading-none"
                    aria-label={signedInLabel}
                    title={userName ?? signedInLabel}>
                    <CircleUser className="nav-user-icon" aria-hidden />
                  </span>

                  <Button
                    size="sm"
                    onClick={handleAuthClick}
                    className="btn text-xs leading-none font-semibold">
                    Signout
                  </Button>
                </div>

                <button
                  type="button"
                  className="-m-0.5 rounded-lg p-2 text-zinc-600 transition-colors hover:bg-zinc-100 md:hidden"
                  onClick={() => setMobileOpen((o) => !o)}
                  aria-expanded={mobileOpen}
                  aria-controls="mobile-nav-menu"
                  aria-label={mobileOpen ? 'Close menu' : 'Open menu'}>
                  <MobileMenuIcon open={mobileOpen} />
                </button>
              </>
            : <>
                <Button
                  onClick={handleAuthClick}
                  size="sm"
                  variant="secondary"
                  className="hidden md:inline-flex">
                  REGISTER /LOGIN
                </Button>

                <a href="#upload" className="cta hidden md:inline-flex">
                  Get Started
                </a>

                <button
                  type="button"
                  className="-m-0.5 rounded-lg p-2 text-zinc-600 transition-colors hover:bg-zinc-100 md:hidden"
                  onClick={() => setMobileOpen((o) => !o)}
                  aria-expanded={mobileOpen}
                  aria-controls="mobile-nav-menu"
                  aria-label={mobileOpen ? 'Close menu' : 'Open menu'}>
                  <MobileMenuIcon open={mobileOpen} />
                </button>
              </>
            }
          </div>
        </nav>

        <div
          id="mobile-nav-menu"
          className={`absolute top-full right-0 left-0 z-60 border-b border-zinc-100 bg-background/98 shadow-xl backdrop-blur-sm md:hidden ${
            mobileOpen ? 'pointer-events-auto' : 'pointer-events-none'
          }`}>
          <div
            className={`grid w-full overflow-hidden transition-[grid-template-rows] duration-520 ease-in-out motion-reduce:transition-none ${
              mobileOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
            }`}>
            <div className="min-h-0">
              <nav
                className="mx-auto flex w-full max-w-7xl flex-col gap-1 px-4 pt-4 pb-5 text-right sm:px-6"
                aria-label="Mobile navigation">
                {isSignedIn ?
                  <>
                    <Link
                      to="/dashboard"
                      className={mobileRow(mobileOpen, 'delay-150')}
                      onClick={closeMobile}>
                      Dashboard
                    </Link>
                    {userName ?
                      <p
                        title={userName}
                        className={mobileRow(
                          mobileOpen,
                          'delay-200',
                          'font-medium! text-zinc-600'
                        )}>
                        {userName}
                      </p>
                    : null}
                    <button
                      type="button"
                      className={mobileRow(
                        mobileOpen,
                        userName ? 'delay-300' : 'delay-200',
                        'cursor-pointer text-right text-primary disabled:cursor-not-allowed disabled:opacity-50'
                      )}
                      onClick={() => {
                        closeMobile();
                        void handleAuthClick();
                      }}>
                      Signout
                    </button>
                  </>
                : <>
                    <button
                      type="button"
                      className={mobileRow(
                        mobileOpen,
                        'delay-150',
                        'cursor-pointer text-right'
                      )}
                      onClick={() => {
                        closeMobile();
                        void handleAuthClick();
                      }}>
                      Register / Login
                    </button>
                    <a
                      href="#upload"
                      className={mobileRow(mobileOpen, 'delay-200')}
                      onClick={closeMobile}>
                      Get Started
                    </a>
                  </>
                }
              </nav>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
