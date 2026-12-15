import { useState } from 'react';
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
} from 'lucide-react';
import type { ProjectSummary, Track } from '../lib/api';

interface CatalogViewProps {
  projects: ProjectSummary[];
  openAiConfigured: boolean;
  onOpenProject: (slug: string) => void;
  onOpenCertificate: (publicCode: string) => void;
}

const TRACK_META: Record<Track, { label: string; color: string; icon: typeof Database }> = {
  SQL: { label: 'SQL & Datos', color: 'text-sky-400 bg-sky-500/10', icon: Database },
  PYTHON: { label: 'Python Ingeniería', color: 'text-amber-400 bg-amber-500/10', icon: Terminal },
  JAVA: { label: 'Java 21 OOP', color: 'text-rose-400 bg-rose-500/10', icon: Coffee },
};

export function CatalogView({
  projects,
  openAiConfigured,
  onOpenProject,
  onOpenCertificate,
}: CatalogViewProps) {
  const [filter, setFilter] = useState<'ALL' | Track>('ALL');

  const visible = filter === 'ALL' ? projects : projects.filter((p) => p.track === filter);

  const totalStages = projects.reduce((sum, p) => sum + p.stagesCount, 0);
  const completedStages = projects.reduce((sum, p) => sum + p.passedStagesCount, 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Studio Header */}
      <section className="flex flex-col justify-between gap-6 border-b border-white/10 pb-8 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Proyectos de Ingeniería y Datos
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400 sm:text-base">
            Sin cuestionarios de opción múltiple. Construye sistemas multi-archivo en el IDE, ejecuta
            suites de unit tests reales y recibe Code Review semántico con ChatGPT.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-lg border border-white/10 bg-[#111620] px-4 py-2.5">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Progreso global
            </div>
            <div className="mt-0.5 font-mono text-lg font-semibold text-slate-100">
              {completedStages} <span className="text-sm font-normal text-slate-500">/ {totalStages} etapas</span>
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#111620] px-4 py-2.5">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Evaluador IA
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-slate-200">
              <Sparkles className={`h-4 w-4 ${openAiConfigured ? 'text-emerald-400' : 'text-amber-400'}`} />
              {openAiConfigured ? 'ChatGPT Activo' : 'Analizador Local'}
            </div>
          </div>
        </div>
      </section>

      {/* Track Filters */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-lg border border-white/10 bg-[#111620] p-1">
          {(['ALL', 'SQL', 'PYTHON', 'JAVA'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilter(t)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === t
                  ? 'bg-[#1e2636] text-slate-100 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t === 'ALL' ? 'Todas las rutas' : TRACK_META[t].label}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-500">
          {visible.length} proyecto{visible.length === 1 ? '' : 's'} disponible{visible.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Projects Grid */}
      <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
        {visible.map((project) => {
          const meta = TRACK_META[project.track];
          const Icon = meta.icon;
          const pct = project.stagesCount
            ? Math.round((100 * project.passedStagesCount) / project.stagesCount)
            : 0;
          const isComplete = project.passedStagesCount === project.stagesCount && project.stagesCount > 0;

          return (
            <article
              key={project.id}
              className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#111620] p-6 transition hover:border-white/20"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${meta.color}`}>
                      <Icon className="h-3.5 w-3.5" />
                      {project.track}
                    </span>

                    {project.isBoss ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-300">
                        <Bug className="h-3.5 w-3.5" />
                        Proyecto Jefe · Debugging
                      </span>
                    ) : (
                      <span className="rounded-md bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-300">
                        {project.stagesCount} etapas
                      </span>
                    )}
                  </div>

                  <span className="flex items-center gap-1 text-xs text-slate-400">
                    <Clock className="h-3.5 w-3.5" />
                    {project.estimatedMinutes} min
                  </span>
                </div>

                <h2 className="mt-4 text-lg font-semibold text-slate-100">{project.title}</h2>
                <p className="mt-1 text-xs font-medium text-slate-400">{project.subtitle}</p>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">{project.description}</p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {project.skillTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-white/10 bg-[#0b0e14] px-2 py-0.5 text-[11px] font-medium text-slate-400"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-6 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">
                    Etapas aprobadas:{' '}
                    <strong className="font-mono text-slate-200">
                      {project.passedStagesCount}/{project.stagesCount}
                    </strong>
                  </span>
                  <span className="font-mono text-slate-400">{pct}%</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#0b0e14]">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isComplete ? 'bg-emerald-400' : 'bg-sky-400'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenProject(project.slug)}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-white"
                  >
                    {isComplete ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                        Revisar Workspace
                      </>
                    ) : project.passedStagesCount > 0 ? (
                      <>
                        Continuar Proyecto
                        <ArrowRight className="h-4 w-4" />
                      </>
                    ) : (
                      <>
                        Abrir en Studio
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>

                  {project.certificate && (
                    <button
                      type="button"
                      onClick={() => onOpenCertificate(project.certificate!.publicCode)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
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
