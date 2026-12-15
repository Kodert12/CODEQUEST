import { useEffect, useState } from 'react';
import { TerminalSquare, FolderGit2, BarChart3, UserCheck, LogOut } from 'lucide-react';
import {
  api,
  setStoredToken,
  type ProfileOverview,
  type ProjectSummary,
  type User,
} from './lib/api';
import { CatalogView } from './components/CatalogView';
import { WorkspaceView } from './components/WorkspaceView';
import { ProfileView } from './components/ProfileView';
import { CertificateView } from './components/CertificateView';
import { AuthModal } from './components/AuthModal';

type RouteState =
  | { view: 'catalog' }
  | { view: 'workspace'; slug: string }
  | { view: 'profile' }
  | { view: 'certificate'; publicCode: string };

function parseLocation(): RouteState {
  const path = window.location.pathname;
  if (path.startsWith('/project/')) {
    return { view: 'workspace', slug: decodeURIComponent(path.replace('/project/', '')) };
  }
  if (path === '/profile') {
    return { view: 'profile' };
  }
  if (path.startsWith('/cert/')) {
    return { view: 'certificate', publicCode: decodeURIComponent(path.replace('/cert/', '')) };
  }
  return { view: 'catalog' };
}

export function App() {
  const [route, setRoute] = useState<RouteState>(parseLocation);
  const [user, setUser] = useState<User | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [overview, setOverview] = useState<ProfileOverview | null>(null);
  const [profileError, setProfileError] = useState('');
  const [openAiConfigured, setOpenAiConfigured] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [bootError, setBootError] = useState('');

  function navigate(next: RouteState) {
    const url =
      next.view === 'catalog'
        ? '/'
        : next.view === 'workspace'
        ? `/project/${encodeURIComponent(next.slug)}`
        : next.view === 'profile'
        ? '/profile'
        : `/cert/${encodeURIComponent(next.publicCode)}`;
    window.history.pushState({}, '', url);
    setRoute(next);
  }

  async function refreshData() {
    const [projRes, provRes] = await Promise.all([api.listProjects(), api.getProviders()]);
    setProjects(projRes.projects);
    setOpenAiConfigured(provRes.openAiConfigured);
  }

  async function refreshProfile() {
    setProfileError('');
    try {
      const ov = await api.getProfileOverview();
      setOverview(ov);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'No se pudo cargar el perfil');
    }
  }

  useEffect(() => {
    const onPop = () => setRoute(parseLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    api
      .ensureSession()
      .then(async (u) => {
        setUser(u);
        await refreshData();
      })
      .catch((err) => {
        setBootError(err instanceof Error ? err.message : 'No se pudo conectar con la API');
      });
  }, []);

  const userId = user?.id;

  useEffect(() => {
    if (route.view !== 'profile' || !userId) return;
    let cancelled = false;
    api
      .getProfileOverview()
      .then((ov) => {
        if (!cancelled) {
          setOverview(ov);
          setProfileError('');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setProfileError(err instanceof Error ? err.message : 'No se pudo cargar el perfil');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [route.view, userId]);

  async function handleLogout() {
    setStoredToken(null);
    const guest = await api.ensureSession();
    setUser(guest);
    await refreshData();
    if (route.view === 'profile') await refreshProfile();
  }

  return (
    <div className="min-h-screen bg-[#0b0e14] text-[#e6edf3]">
      {/* Studio Top Bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/10 bg-[#0b0e14]/95 px-4 backdrop-blur-md sm:px-6 print:hidden">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => navigate({ view: 'catalog' })}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#161e2e] border border-white/10 text-sky-400">
              <TerminalSquare className="h-4 w-4" />
            </span>
            <span className="text-sm font-bold tracking-tight text-slate-100">
              CodeQuest <span className="font-mono font-normal text-slate-400">Studio</span>
            </span>
          </button>

          <nav className="flex items-center gap-1" aria-label="Navegación principal">
            <button
              type="button"
              onClick={() => navigate({ view: 'catalog' })}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                route.view === 'catalog' || route.view === 'workspace'
                  ? 'bg-[#171f2e] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FolderGit2 className="h-3.5 w-3.5" />
              Proyectos
            </button>

            <button
              type="button"
              onClick={() => navigate({ view: 'profile' })}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                route.view === 'profile'
                  ? 'bg-[#171f2e] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Skill Tree &amp; Perfil
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {user && (
            <>
              <span className="hidden font-mono text-xs text-slate-400 sm:inline">
                @{user.handle}
              </span>
              {user.isGuest ? (
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  Guardar cuenta
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Cerrar sesión"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#111620] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Salir</span>
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {bootError && route.view !== 'certificate' ? (
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6">
            <h2 className="text-base font-semibold text-rose-200">Backend no disponible</h2>
            <p className="mt-2 text-xs text-rose-300">{bootError}</p>
          </div>
        </div>
      ) : (
        <main>
          {route.view === 'catalog' && (
            <CatalogView
              projects={projects}
              openAiConfigured={openAiConfigured}
              onOpenProject={(slug) => navigate({ view: 'workspace', slug })}
              onOpenCertificate={(publicCode) => navigate({ view: 'certificate', publicCode })}
            />
          )}

          {route.view === 'workspace' && (
            <WorkspaceView
              slug={route.slug}
              onBack={() => navigate({ view: 'catalog' })}
              onProjectUpdated={() => {
                refreshData().catch(() => {});
              }}
              onOpenCertificate={(publicCode) => navigate({ view: 'certificate', publicCode })}
            />
          )}

          {route.view === 'profile' &&
            (overview ? (
              <ProfileView
                overview={overview}
                onOpenProject={(slug) => navigate({ view: 'workspace', slug })}
                onOpenCertificate={(publicCode) => navigate({ view: 'certificate', publicCode })}
                onUpgradeAccount={() => setAuthOpen(true)}
                onUserUpdated={(updatedUser) => {
                  setUser(updatedUser);
                  setOverview((prev) => (prev ? { ...prev, user: updatedUser } : prev));
                }}
              />
            ) : profileError ? (
              <div className="mx-auto max-w-xl px-4 py-16 text-center">
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6">
                  <p className="text-sm text-rose-200">{profileError}</p>
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-slate-400">
                Cargando perfil y Skill Tree...
              </div>
            ))}

          {route.view === 'certificate' && (
            <CertificateView
              publicCode={route.publicCode}
              onBack={() => navigate({ view: 'catalog' })}
            />
          )}
        </main>
      )}

      <AuthModal
        open={authOpen}
        isGuestUpgrade={Boolean(user?.isGuest)}
        onClose={() => setAuthOpen(false)}
        onSuccess={async (newUser) => {
          setUser(newUser);
          await refreshData();
          if (route.view === 'profile') await refreshProfile();
        }}
      />
    </div>
  );
}

export default App;
