import { useEffect, useState } from 'react';
import {
  FolderGit2,
  BarChart3,
  UserCheck,
  LogOut,
  Moon,
  Sun,
  Waves,
  Sparkles,
  CheckCircle2,
  GraduationCap,
  ExternalLink,
} from 'lucide-react';
import {
  api,
  setStoredToken,
  type ProfileOverview,
  type ProjectSummary,
  type User,
} from './lib/api';
import { applyTheme, getInitialTheme, type ThemeMode } from './lib/theme';
import { CatalogView } from './components/CatalogView';
import { WorkspaceView } from './components/WorkspaceView';
import { ProfileView } from './components/ProfileView';
import { CertificateView } from './components/CertificateView';
import { AuthModal } from './components/AuthModal';

type RouteState =
  | { view: 'catalog' }
  | { view: 'academia' }
  | { view: 'workspace'; slug: string }
  | { view: 'profile' }
  | { view: 'certificate'; publicCode: string };

function parseLocation(): RouteState {
  const path = window.location.pathname;
  if (path === '/academia') {
    return { view: 'academia' };
  }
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

const THEME_OPTIONS: Array<{ id: ThemeMode; label: string; icon: typeof Moon }> = [
  { id: 'dark', label: 'Oscuro', icon: Moon },
  { id: 'light', label: 'Claro', icon: Sun },
  { id: 'sea', label: 'Marino', icon: Waves },
];

export function App() {
  const [route, setRoute] = useState<RouteState>(parseLocation);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [user, setUser] = useState<User | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [overview, setOverview] = useState<ProfileOverview | null>(null);
  const [profileError, setProfileError] = useState('');
  const [openAiConfigured, setOpenAiConfigured] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [bootError, setBootError] = useState('');

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  function navigate(next: RouteState) {
    const url =
      next.view === 'catalog'
        ? '/'
        : next.view === 'academia'
        ? '/academia'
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

  const totalStages = projects.reduce((sum, p) => sum + p.stagesCount, 0);
  const completedStages = projects.reduce((sum, p) => sum + p.passedStagesCount, 0);
  const isFullWidth = route.view === 'workspace' || route.view === 'academia';

  return (
    <div
      className={`min-h-screen ${isFullWidth ? 'pb-0' : 'pb-20 md:pb-0'}`}
      style={{ color: 'var(--text)' }}
    >
      {/* Original CodeQuest Topbar */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md print:hidden"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg) 88%, transparent)',
          borderColor: 'var(--line)',
        }}
      >
        <div
          className={`mx-auto flex h-16 items-center justify-between gap-3 px-4 sm:px-6 ${
            isFullWidth ? 'max-w-full' : 'max-w-6xl'
          }`}
        >
          {/* Brand Mark */}
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate({ view: 'catalog' })}
              className="flex items-center gap-2.5 text-left"
            >
              <span className="cq-mark" aria-hidden="true">
                <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="10 8 4 14 10 20" />
                  <polyline points="18 8 24 14 18 20" />
                  <line x1="15.5" y1="6" x2="12.5" y2="22" />
                </svg>
              </span>
              <span className="text-lg font-extrabold tracking-tight" style={{ color: 'var(--text)' }}>
                Code<em className="not-italic" style={{ color: 'var(--accent)' }}>Quest</em>
              </span>
            </button>

            {/* Centered-style Pill Navigation (Desktop) */}
            <nav
              className="cq-nav-pill hidden items-center gap-1 p-1 md:flex"
              aria-label="Navegación principal"
            >
              <button
                type="button"
                onClick={() => navigate({ view: 'catalog' })}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition"
                style={
                  route.view === 'catalog' || route.view === 'workspace'
                    ? { backgroundColor: 'var(--tint)', color: 'var(--accent)' }
                    : { color: 'var(--dim)' }
                }
              >
                <FolderGit2 className="h-3.5 w-3.5" />
                Proyectos
              </button>

              <button
                type="button"
                onClick={() => navigate({ view: 'academia' })}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition"
                style={
                  route.view === 'academia'
                    ? { backgroundColor: 'var(--tint)', color: 'var(--accent)' }
                    : { color: 'var(--dim)' }
                }
              >
                <GraduationCap className="h-3.5 w-3.5" />
                Academia Desde Cero
              </button>

              <button
                type="button"
                onClick={() => navigate({ view: 'profile' })}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition"
                style={
                  route.view === 'profile'
                    ? { backgroundColor: 'var(--tint)', color: 'var(--accent)' }
                    : { color: 'var(--dim)' }
                }
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Skill Tree &amp; Perfil
              </button>
            </nav>
          </div>

          {/* Right Rail: Progress + 3 Themes (Oscuro / Claro / Marino) + Account */}
          <div className="flex items-center gap-2 sm:gap-3">
            {totalStages > 0 && (
              <div
                className="hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold lg:flex"
                style={{ backgroundColor: 'var(--panel)', border: '1px solid var(--line)' }}
                title="Etapas aprobadas"
              >
                <CheckCircle2 className="h-3.5 w-3.5" style={{ color: 'var(--green)' }} />
                <span>
                  {completedStages}/{totalStages}
                </span>
              </div>
            )}

            {/* Theme Switcher */}
            <div
              className="inline-flex items-center rounded-full p-0.5"
              style={{ backgroundColor: 'var(--panel)', border: '1px solid var(--line)' }}
              role="group"
              aria-label="Selector de tema"
            >
              {THEME_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    title={`Tema ${opt.label}`}
                    aria-label={`Tema ${opt.label}`}
                    className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold transition"
                    style={
                      active
                        ? { backgroundColor: 'var(--violet)', color: '#ffffff' }
                        : { color: 'var(--dim)' }
                    }
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden xl:inline">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {user && (
              <>
                <span
                  className="hidden font-mono text-xs sm:inline"
                  style={{ color: 'var(--dim)' }}
                >
                  @{user.handle}
                </span>
                {user.isGuest ? (
                  <button
                    type="button"
                    onClick={() => setAuthOpen(true)}
                    className="cq-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Guardar cuenta</span>
                    <span className="sm:hidden">Cuenta</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleLogout}
                    title="Cerrar sesión"
                    className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition"
                    style={{
                      backgroundColor: 'var(--panel)',
                      border: '1px solid var(--line)',
                      color: 'var(--text)',
                    }}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Salir</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      {bootError && route.view !== 'certificate' && route.view !== 'academia' ? (
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <div className="cq-card p-6">
            <h2 className="text-base font-semibold" style={{ color: 'var(--red)' }}>
              Backend no disponible
            </h2>
            <p className="mt-2 text-xs" style={{ color: 'var(--dim)' }}>
              {bootError}
            </p>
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
              onOpenProfile={() => navigate({ view: 'profile' })}
              onOpenAcademia={() => navigate({ view: 'academia' })}
            />
          )}

          {route.view === 'academia' && (
            <div className="flex h-[calc(100vh-4rem)] flex-col">
              <div
                className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
                style={{
                  backgroundColor: 'var(--card)',
                  borderColor: 'var(--line)',
                  color: 'var(--dim)',
                }}
              >
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <span className="font-semibold" style={{ color: 'var(--text)' }}>
                    Academia Desde Cero
                  </span>
                  <span className="hidden sm:inline">
                    · SQL, Python, Java, Matemáticas para lógica e Inglés técnico paso a paso
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href="/academia-raw"
                    target="_blank"
                    rel="noreferrer"
                    className="cq-btn-soft inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                  >
                    Pantalla completa
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => navigate({ view: 'catalog' })}
                    className="cq-btn-primary rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                  >
                    Ir a Proyectos Reales
                  </button>
                </div>
              </div>
              <iframe
                src="/academia-raw"
                title="CodeQuest Academia Desde Cero"
                className="w-full flex-1 border-0"
              />
            </div>
          )}

          {route.view === 'workspace' && (
            <WorkspaceView
              slug={route.slug}
              theme={theme}
              onBack={() => navigate({ view: 'catalog' })}
              onOpenAcademia={() => navigate({ view: 'academia' })}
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
                onOpenAcademia={() => navigate({ view: 'academia' })}
                onUpgradeAccount={() => setAuthOpen(true)}
                onUserUpdated={(updatedUser) => {
                  setUser(updatedUser);
                  setOverview((prev) => (prev ? { ...prev, user: updatedUser } : prev));
                }}
              />
            ) : profileError ? (
              <div className="mx-auto max-w-xl px-4 py-16 text-center">
                <div className="cq-card p-6">
                  <p className="text-sm" style={{ color: 'var(--red)' }}>
                    {profileError}
                  </p>
                </div>
              </div>
            ) : (
              <div
                className="mx-auto max-w-xl px-4 py-16 text-center text-sm"
                style={{ color: 'var(--dim)' }}
              >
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

      {/* Original CodeQuest Mobile Bottom Nav */}
      {!isFullWidth && (
        <nav
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 gap-1 border-t px-2 py-1.5 backdrop-blur-md md:hidden print:hidden"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--card) 95%, transparent)',
            borderColor: 'var(--line)',
          }}
          aria-label="Menú móvil"
        >
          <button
            type="button"
            onClick={() => navigate({ view: 'catalog' })}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold"
            style={
              route.view === 'catalog'
                ? { backgroundColor: 'var(--tint)', color: 'var(--accent)' }
                : { color: 'var(--dim)' }
            }
          >
            <FolderGit2 className="h-4 w-4" />
            Proyectos
          </button>
          <button
            type="button"
            onClick={() => navigate({ view: 'academia' })}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold"
            style={{ color: 'var(--dim)' }}
          >
            <GraduationCap className="h-4 w-4" />
            Academia
          </button>
          <button
            type="button"
            onClick={() => navigate({ view: 'profile' })}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold"
            style={
              route.view === 'profile'
                ? { backgroundColor: 'var(--tint)', color: 'var(--accent)' }
                : { color: 'var(--dim)' }
            }
          >
            <BarChart3 className="h-4 w-4" />
            Perfil
          </button>
          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold"
            style={{ color: 'var(--dim)' }}
          >
            <Sparkles className="h-4 w-4" />
            {user?.isGuest ? 'Cuenta' : 'Sesión'}
          </button>
        </nav>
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
