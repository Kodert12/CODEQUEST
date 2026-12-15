import { useEffect, useState } from 'react';
import {
  Database,
  Terminal,
  Coffee,
  ArrowRight,
  CheckCircle2,
  Clock,
  Bug,
  Award,
  Sparkles,
  BarChart3,
  GraduationCap,
  BookOpen,
} from 'lucide-react';
import type { ProjectSummary, Track } from '../lib/api';
import {
  getProjectReadiness,
  readAcademiaProgress,
  TOTAL_ACADEMIA_LESSONS,
} from '../lib/curriculumBridge';

interface CatalogViewProps {
  projects: ProjectSummary[];
  openAiConfigured: boolean;
  onOpenProject: (slug: string) => void;
  onOpenCertificate: (publicCode: string) => void;
  onOpenProfile: () => void;
  onOpenAcademia: () => void;
}

const TRACK_META: Record<
  Track,
  { label: string; colorVar: string; icon: typeof Database }
> = {
  SQL: { label: 'SQL & Datos', colorVar: '#56dec1', icon: Database },
  PYTHON: { label: 'Python Ingeniería', colorVar: '#ffb275', icon: Terminal },
  JAVA: { label: 'Java OOP', colorVar: '#b2a3ff', icon: Coffee },
};

const STARS = Array.from({ length: 42 }, (_, i) => ({
  cx: (i * 137) % 439,
  cy: (i * i * 71) % 279,
  r: (i % 3) * 0.6 + 0.5,
}));

function OrbitMascot() {
  return (
    <svg
      className="w-full max-w-[330px] select-none drop-shadow-xl"
      viewBox="0 0 440 280"
      aria-hidden="true"
    >
      {STARS.map((s, idx) => (
        <circle key={idx} fill="white" opacity="0.65" cx={s.cx} cy={s.cy} r={s.r} />
      ))}
      <g transform="rotate(-22 235 150)">
        <circle cx="235" cy="150" r="112" fill="#ae8aff" />
        <path
          d="M132 127 Q236 186 340 127M146 196 Q230 240 324 196"
          stroke="#9672ee"
          strokeWidth="26"
          fill="none"
        />
        <ellipse
          cx="235"
          cy="150"
          rx="198"
          ry="41"
          stroke="#e3d2ff"
          strokeWidth="9"
          fill="none"
        />
      </g>
      <g transform="rotate(10 235 140)" stroke="#382077" strokeWidth="6">
        <rect x="187" y="132" width="96" height="96" rx="35" fill="#d6d9ff" />
        <path
          d="M196 159L160 186M273 154L310 114M209 210L198 242M260 211L278 237"
          stroke="#fff"
          strokeWidth="26"
          strokeLinecap="round"
        />
        <rect x="150" y="39" width="169" height="123" rx="56" fill="#fff" />
        <rect x="166" y="60" width="137" height="84" rx="38" fill="#251d56" />
        <path
          d="M207 94v13M259 94v13"
          stroke="#62ffdf"
          strokeLinecap="round"
          strokeWidth="13"
        />
        <path d="M221 116q12 14 24 0" fill="none" stroke="#62ffdf" />
        <text
          x="210"
          y="198"
          fill="#5632ac"
          stroke="none"
          fontSize="26"
          fontWeight="bold"
        >
          &lt;/&gt;
        </text>
      </g>
    </svg>
  );
}

export function CatalogView({
  projects,
  openAiConfigured,
  onOpenProject,
  onOpenCertificate,
  onOpenProfile,
  onOpenAcademia,
}: CatalogViewProps) {
  const [filter, setFilter] = useState<'ALL' | Track>('ALL');
  const [academia, setAcademia] = useState(readAcademiaProgress);

  useEffect(() => {
    const sync = () => setAcademia(readAcademiaProgress());
    window.addEventListener('focus', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('focus', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const visible = filter === 'ALL' ? projects : projects.filter((p) => p.track === filter);
  const totalStages = projects.reduce((sum, p) => sum + p.stagesCount, 0);
  const completedStages = projects.reduce((sum, p) => sum + p.passedStagesCount, 0);
  const globalPct = totalStages > 0 ? Math.round((completedStages / totalStages) * 100) : 0;
  const academiaPct = Math.round((academia.totalCompletedLessons / TOTAL_ACADEMIA_LESSONS) * 100);

  const nextProject =
    projects.find((p) => p.passedStagesCount > 0 && p.passedStagesCount < p.stagesCount) ||
    projects.find((p) => p.passedStagesCount === 0) ||
    projects[0];

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-7 sm:px-6">
      {/* Original CodeQuest Hero Banner with Orbital Robot */}
      <section className="cq-hero grid grid-cols-1 items-center gap-6 p-6 sm:p-9 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="relative z-10 space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#d7ceff]">
            <Sparkles className="h-3.5 w-3.5 text-[#56dec1]" />
            CodeQuest · Academia Desde Cero + Proyectos Full-Stack
          </div>

          <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
            Aprende desde cero y construye proyectos reales
          </h1>

          <p className="max-w-xl text-sm leading-relaxed text-[#e7e1ff] sm:text-base">
            Empieza con tu Academia guiada (SQL, Python, Java, Matemáticas para lógica e Inglés
            técnico) y aplica cada concepto directamente en los 9 proyectos reales con IDE y tests.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenAcademia}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#3b2378] shadow-md transition hover:-translate-y-0.5 hover:bg-[#f4f2ff]"
            >
              <GraduationCap className="h-4 w-4" />
              Academia Desde Cero (SQL · Py · Java · Mate · Inglés)
            </button>

            {nextProject && (
              <button
                type="button"
                onClick={() => onOpenProject(nextProject.slug)}
                className="inline-flex items-center gap-2 rounded-xl border border-white/35 bg-white/15 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/25"
              >
                {completedStages > 0 ? 'Continuar Proyecto' : 'Ir a Proyectos'}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenProfile}
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15"
            >
              <BarChart3 className="h-4 w-4" />
              Skill Tree
            </button>
          </div>

          {/* Compact Progress Strip inside Hero */}
          <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-[#e7e1ff]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 font-medium">
              <GraduationCap className="h-3.5 w-3.5 text-[#b2a3ff]" />
              Academia: <strong className="font-mono text-white">{academia.totalCompletedLessons}/{TOTAL_ACADEMIA_LESSONS}</strong> ({academiaPct}%)
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#56dec1]" />
              Proyectos: <strong className="font-mono text-white">{completedStages}/{totalStages}</strong> ({globalPct}%)
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 font-medium">
              <Sparkles className="h-3.5 w-3.5 text-[#ffb275]" />
              Evaluador: <strong className="text-white">{openAiConfigured ? 'IA + Local' : 'Analizador Local'}</strong>
            </span>
          </div>
        </div>

        <div className="flex items-center justify-center">
          <OrbitMascot />
        </div>
      </section>

      {/* Unified Learning Path: Academia -> Projects */}
      <section className="cq-card grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
        <div className="cq-panel flex flex-col justify-between gap-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                Paso 1 · Fundamentos desde cero
              </div>
              <h2 className="mt-1 text-base font-bold" style={{ color: 'var(--text)' }}>
                Academia (SQL, Python, Java, Mate e Inglés)
              </h2>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--dim)' }}>
                Domina sintaxis, lógica matemática y vocabulario técnico en inglés antes o mientras construyes cada proyecto.
              </p>
            </div>
            <span className="cq-chip shrink-0 px-2.5 py-1 font-mono text-xs">
              {academia.xp} XP
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--dim)' }}>
              SQL <strong style={{ color: 'var(--text)' }}>{academia.completedByTrack.SQL}/30</strong> · Python{' '}
              <strong style={{ color: 'var(--text)' }}>{academia.completedByTrack.PYTHON}/30</strong> · Java{' '}
              <strong style={{ color: 'var(--text)' }}>{academia.completedByTrack.JAVA}/30</strong>
            </span>
            <button
              type="button"
              onClick={onOpenAcademia}
              className="cq-btn-soft inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Estudiar en Academia
            </button>
          </div>
        </div>

        <div className="cq-panel flex flex-col justify-between gap-3 p-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--green)' }}>
              Paso 2 · Aplicación en proyectos reales
            </div>
            <h2 className="mt-1 text-base font-bold" style={{ color: 'var(--text)' }}>
              Cada proyecto enlaza sus lecciones, lógica e inglés
            </h2>
            <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--dim)' }}>
              Dentro de cada reto verás exactamente qué lecciones de la Academia te preparan, la lógica matemática detrás del problema y un glosario de inglés técnico.
            </p>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span style={{ color: 'var(--dim)' }}>
              Etapas superadas:{' '}
              <strong className="font-mono" style={{ color: 'var(--text)' }}>
                {completedStages}/{totalStages}
              </strong>
            </span>
            <span className="font-mono font-semibold" style={{ color: 'var(--green)' }}>
              {globalPct}% del portafolio
            </span>
          </div>
        </div>
      </section>

      {/* Section Title + Original Pill Track Tabs */}
      <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-2xl p-1.5"
          style={{
            backgroundColor: 'var(--card)',
            border: '1px solid var(--line)',
            boxShadow: 'var(--shadow)',
          }}
        >
          {(['ALL', 'SQL', 'PYTHON', 'JAVA'] as const).map((t) => {
            const active = filter === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setFilter(t)}
                className="rounded-xl px-4 py-2 text-xs font-bold transition"
                style={
                  active
                    ? { backgroundColor: 'var(--tint)', color: 'var(--accent)' }
                    : { color: 'var(--dim)' }
                }
              >
                {t === 'ALL' ? 'Todas las rutas' : TRACK_META[t].label}
              </button>
            );
          })}
        </div>

        <span className="text-xs font-medium" style={{ color: 'var(--dim)' }}>
          {visible.length} proyecto{visible.length === 1 ? '' : 's'} disponible{visible.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Projects Grid with Original Rounded Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {visible.map((project) => {
          const meta = TRACK_META[project.track];
          const Icon = meta.icon;
          const pct = project.stagesCount
            ? Math.round((100 * project.passedStagesCount) / project.stagesCount)
            : 0;
          const isComplete =
            project.passedStagesCount === project.stagesCount && project.stagesCount > 0;
          const readiness = getProjectReadiness(project.slug, academia);

          return (
            <article
              key={project.id}
              className="cq-card flex flex-col justify-between p-6 transition hover:-translate-y-0.5"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
                      style={{
                        backgroundColor: 'var(--tint)',
                        color: 'var(--accent)',
                      }}
                    >
                      <Icon className="h-3.5 w-3.5" style={{ color: meta.colorVar }} />
                      {project.track}
                    </span>

                    {project.isBoss ? (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold"
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--red) 16%, transparent)',
                          color: 'var(--red)',
                        }}
                      >
                        <Bug className="h-3.5 w-3.5" />
                        Jefe · Debugging
                      </span>
                    ) : (
                      <span
                        className="rounded-full px-2.5 py-1 text-xs font-semibold"
                        style={{ backgroundColor: 'var(--panel)', color: 'var(--dim)' }}
                      >
                        {project.stagesCount} etapas
                      </span>
                    )}
                  </div>

                  <span
                    className="flex items-center gap-1 text-xs font-medium"
                    style={{ color: 'var(--dim)' }}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {project.estimatedMinutes} min
                  </span>
                </div>

                <h2 className="mt-4 text-lg font-bold" style={{ color: 'var(--text)' }}>
                  {project.title}
                </h2>
                <p className="mt-1 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                  {project.subtitle}
                </p>
                <p
                  className="mt-2.5 text-sm leading-relaxed"
                  style={{ color: 'var(--dim)' }}
                >
                  {project.description}
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {project.skillTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-lg px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: 'var(--panel)',
                        border: '1px solid var(--line)',
                        color: 'var(--dim)',
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                {readiness.bridge && (
                  <div
                    className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px]"
                    style={{
                      backgroundColor: 'var(--panel)',
                      border: '1px solid var(--line)',
                    }}
                  >
                    <div className="flex items-center gap-1.5" style={{ color: 'var(--dim)' }}>
                      <GraduationCap className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                      <span>
                        <strong style={{ color: 'var(--text)' }}>{readiness.bridge.recommendedLevel}</strong> ·{' '}
                        {readiness.completedCount}/{readiness.totalCount} lecciones base
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenAcademia}
                      className="font-bold underline-offset-2 hover:underline"
                      style={{ color: readiness.percent === 100 ? 'var(--green)' : 'var(--accent)' }}
                    >
                      {readiness.percent === 100 ? 'Base lista ✓' : 'Repasar base'}
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-6 border-t pt-4" style={{ borderColor: 'var(--line)' }}>
                {/* Connected Stage Dots + Progress Bar */}
                <div className="flex items-center justify-between text-xs">
                  <span style={{ color: 'var(--dim)' }}>
                    Etapas aprobadas:{' '}
                    <strong className="font-mono" style={{ color: 'var(--text)' }}>
                      {project.passedStagesCount}/{project.stagesCount}
                    </strong>
                  </span>
                  <span className="font-mono font-semibold" style={{ color: 'var(--accent)' }}>
                    {pct}%
                  </span>
                </div>

                <div
                  className="mt-2 h-2 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--line)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: isComplete ? 'var(--green)' : 'var(--violet)',
                    }}
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenProject(project.slug)}
                    className="cq-btn-primary inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold"
                  >
                    {isComplete ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" style={{ color: '#56dec1' }} />
                        Revisar Proyecto
                      </>
                    ) : project.passedStagesCount > 0 ? (
                      <>
                        Continuar Misión
                        <ArrowRight className="h-4 w-4" />
                      </>
                    ) : (
                      <>
                        Abrir Misión
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>

                  {project.certificate && (
                    <button
                      type="button"
                      onClick={() => onOpenCertificate(project.certificate!.publicCode)}
                      className="cq-btn-soft inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold"
                    >
                      <Award className="h-4 w-4" />
                      Certificado
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
