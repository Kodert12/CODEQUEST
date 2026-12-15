import { useState } from 'react';
import {
  Award,
  Flame,
  CheckCircle2,
  Terminal,
  Cpu,
  ExternalLink,
  Pencil,
  Check,
  X,
  Loader2,
  GraduationCap,
} from 'lucide-react';
import { api, type ProfileOverview, type User } from '../lib/api';
import { readAcademiaProgress, TOTAL_ACADEMIA_LESSONS } from '../lib/curriculumBridge';

interface ProfileViewProps {
  overview: ProfileOverview;
  onOpenProject: (slug: string) => void;
  onOpenCertificate: (publicCode: string) => void;
  onOpenAcademia: () => void;
  onUpgradeAccount: () => void;
  onUserUpdated: (user: User) => void;
}

function buildHeatmapDays(activity: Array<{ date: string; runsCount: number; passedCount: number }>) {
  const map = new Map(activity.map((a) => [a.date, a]));
  const days: Array<{ date: string; runs: number; passed: number }> = [];
  const today = new Date();
  for (let i = 167; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const item = map.get(iso);
    days.push({
      date: iso,
      runs: item?.runsCount || 0,
      passed: item?.passedCount || 0,
    });
  }
  return days;
}

export function ProfileView({
  overview,
  onOpenProject,
  onOpenCertificate,
  onOpenAcademia,
  onUpgradeAccount,
  onUserUpdated,
}: ProfileViewProps) {
  const { user, stats, skillTree, activity, certificates, recentSubmissions } = overview;
  const heatmap = buildHeatmapDays(activity);
  const academia = readAcademiaProgress();

  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(user.name);
  const [draftBio, setDraftBio] = useState(user.bio);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  function startEdit() {
    setDraftName(user.name);
    setDraftBio(user.bio);
    setSaveError('');
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setSaveError('');
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = draftName.trim();
    if (!trimmedName) {
      setSaveError('El nombre no puede estar vacío.');
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      const res = await api.updateProfile({
        name: trimmedName,
        bio: draftBio.trim(),
      });
      onUserUpdated(res.user);
      setEditing(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'No se pudo actualizar el perfil');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      {/* Header Profile Card */}
      <section className="cq-card p-6">
        {editing ? (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                  Editar perfil
                </h2>
                <span
                  className="rounded-lg px-2 py-0.5 font-mono text-xs"
                  style={{ backgroundColor: 'var(--panel)', color: 'var(--dim)' }}
                >
                  @{user.handle}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cancelEdit}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--panel)',
                    border: '1px solid var(--line)',
                    color: 'var(--text)',
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="cq-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  Guardar cambios
                </button>
              </div>
            </div>

            {saveError && (
              <div
                className="rounded-xl px-3 py-2 text-xs"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--red) 14%, transparent)',
                  border: '1px solid color-mix(in srgb, var(--red) 35%, transparent)',
                  color: 'var(--red)',
                }}
              >
                {saveError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--dim)' }}>
                  Nombre visible
                </label>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={80}
                  placeholder="Tu nombre"
                  className="cq-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--dim)' }}>
                  Biografía técnica
                </label>
                <input
                  type="text"
                  value={draftBio}
                  onChange={(e) => setDraftBio(e.target.value)}
                  maxLength={220}
                  placeholder="Ej. Backend Engineer · SQL & Java"
                  className="cq-input w-full px-3 py-2 text-sm"
                />
              </div>
            </div>
          </form>
        ) : (
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-extrabold" style={{ color: 'var(--text)' }}>
                  {user.name}
                </h1>
                <span
                  className="rounded-lg px-2 py-0.5 font-mono text-xs"
                  style={{ backgroundColor: 'var(--panel)', color: 'var(--dim)' }}
                >
                  @{user.handle}
                </span>
                {user.isGuest && (
                  <span
                    className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--warn) 16%, transparent)',
                      color: 'var(--warn)',
                    }}
                  >
                    Sesión Invitado
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm" style={{ color: 'var(--dim)' }}>
                {user.bio || 'Sin biografía técnica configurada.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={startEdit}
                className="cq-btn-soft inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar perfil
              </button>

              {user.isGuest && (
                <button
                  type="button"
                  onClick={onUpgradeAccount}
                  className="cq-btn-primary rounded-xl px-4 py-2 text-sm font-bold"
                >
                  Guardar progreso en cuenta cloud
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Metrics Strip */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="cq-card p-4">
          <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--dim)' }}>
            <Flame className="h-4 w-4" style={{ color: 'var(--warn)' }} />
            Racha actual
          </div>
          <div className="mt-2 font-mono text-2xl font-bold" style={{ color: 'var(--text)' }}>
            {stats.streak}{' '}
            <span className="text-xs font-normal" style={{ color: 'var(--dim)' }}>
              días
            </span>
          </div>
        </div>

        <div className="cq-card p-4">
          <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--dim)' }}>
            <CheckCircle2 className="h-4 w-4" style={{ color: 'var(--green)' }} />
            Etapas aprobadas
          </div>
          <div className="mt-2 font-mono text-2xl font-bold" style={{ color: 'var(--text)' }}>
            {stats.passedStages}
            <span className="text-sm font-normal" style={{ color: 'var(--dim)' }}>
              /{stats.totalStages}
            </span>
          </div>
        </div>

        <div className="cq-card p-4">
          <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--dim)' }}>
            <Terminal className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            Ejecuciones Sandbox
          </div>
          <div className="mt-2 font-mono text-2xl font-bold" style={{ color: 'var(--text)' }}>
            {stats.totalRuns}
          </div>
        </div>

        <div className="cq-card p-4">
          <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--dim)' }}>
            <Cpu className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            Score IA promedio
          </div>
          <div className="mt-2 font-mono text-2xl font-bold" style={{ color: 'var(--text)' }}>
            {stats.avgAiScore !== null ? `${stats.avgAiScore}/100` : '—'}
          </div>
        </div>

        <div className="cq-card p-4">
          <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--dim)' }}>
            <Award className="h-4 w-4" style={{ color: 'var(--green)' }} />
            Certificados
          </div>
          <div className="mt-2 font-mono text-2xl font-bold" style={{ color: 'var(--text)' }}>
            {stats.certificatesCount}
          </div>
        </div>
      </section>

      {/* Unified Academia Progress */}
      <section className="cq-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                Avance en Academia Desde Cero
              </h2>
              <span className="cq-chip px-2.5 py-0.5 font-mono text-xs">
                {academia.xp} XP
              </span>
            </div>
            <p className="mt-1 text-xs" style={{ color: 'var(--dim)' }}>
              {academia.totalCompletedLessons}/{TOTAL_ACADEMIA_LESSONS} lecciones completadas en SQL, Python y Java · {academia.completedByTrack.REALMS} sesión(es) de Matemáticas/Inglés.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAcademia}
            className="cq-btn-soft inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <GraduationCap className="h-4 w-4" />
            Continuar en Academia
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(
            [
              { label: 'SQL Desde Cero', count: academia.completedByTrack.SQL, color: 'var(--green)' },
              { label: 'Python Desde Cero', count: academia.completedByTrack.PYTHON, color: 'var(--warn)' },
              { label: 'Java Desde Cero', count: academia.completedByTrack.JAVA, color: 'var(--accent)' },
            ] as const
          ).map((item) => {
            const p = Math.round((item.count / 30) * 100);
            return (
              <div key={item.label} className="cq-panel p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold" style={{ color: 'var(--text)' }}>
                    {item.label}
                  </span>
                  <span className="font-mono" style={{ color: 'var(--dim)' }}>
                    {item.count}/30 ({p}%)
                  </span>
                </div>
                <div
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--line)' }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${p}%`, backgroundColor: item.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Heatmap + Skill Tree */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Skill Tree */}
        <section className="cq-card p-6 lg:col-span-6">
          <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
            Skill Tree Técnico
          </h2>
          <p className="mt-1 text-xs" style={{ color: 'var(--dim)' }}>
            Dominio real medido por proyectos aprobados y calificación del Code Review IA.
          </p>

          <div className="mt-5 space-y-4">
            {skillTree.map((skill) => (
              <div key={skill.tag}>
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold" style={{ color: 'var(--text)' }}>
                      {skill.tag}
                    </span>
                    <span className="font-mono text-[10px]" style={{ color: 'var(--dim)' }}>
                      {skill.tracks.join(' · ')}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    {skill.avgAiScore !== null && (
                      <span style={{ color: 'var(--accent)' }}>IA {skill.avgAiScore}</span>
                    )}
                    <span style={{ color: 'var(--text)' }}>{skill.masteryPercent}%</span>
                  </div>
                </div>
                <div
                  className="mt-1.5 h-2 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--line)' }}
                >
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${skill.masteryPercent}%`,
                      backgroundColor: skill.masteryPercent === 100 ? 'var(--green)' : 'var(--violet)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Activity Heatmap */}
        <section className="cq-card p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                Actividad en Sandbox (24 semanas)
              </h2>
              <p className="mt-1 text-xs" style={{ color: 'var(--dim)' }}>
                Cada celda representa un día de práctica técnica.
              </p>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <div className="grid grid-flow-col grid-rows-7 gap-1.5">
              {heatmap.map((d) => {
                const bg =
                  d.runs === 0
                    ? 'var(--panel)'
                    : d.passed > 0 && d.runs >= 4
                    ? 'var(--green)'
                    : d.passed > 0
                    ? 'color-mix(in srgb, var(--green) 68%, transparent)'
                    : 'color-mix(in srgb, var(--violet) 65%, transparent)';
                return (
                  <div
                    key={d.date}
                    title={`${d.date}: ${d.runs} ejecuciones (${d.passed} aprobadas)`}
                    className="h-3.5 w-3.5 rounded-[3px]"
                    style={{ backgroundColor: bg }}
                  />
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-end gap-2 text-[11px]" style={{ color: 'var(--dim)' }}>
            <span>Menos</span>
            <span className="h-3 w-3 rounded-[2px]" style={{ backgroundColor: 'var(--panel)' }} />
            <span
              className="h-3 w-3 rounded-[2px]"
              style={{ backgroundColor: 'color-mix(in srgb, var(--violet) 65%, transparent)' }}
            />
            <span
              className="h-3 w-3 rounded-[2px]"
              style={{ backgroundColor: 'color-mix(in srgb, var(--green) 68%, transparent)' }}
            />
            <span className="h-3 w-3 rounded-[2px]" style={{ backgroundColor: 'var(--green)' }} />
            <span>Más</span>
          </div>
        </section>
      </div>

      {/* Certificates + Recent Runs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="cq-card p-6 lg:col-span-6">
          <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
            Certificados Verificables
          </h2>
          <p className="mt-1 text-xs" style={{ color: 'var(--dim)' }}>
            Incluyen enlace público y snapshot de tu código aprobado.
          </p>

          {certificates.length === 0 ? (
            <p
              className="mt-6 rounded-xl border border-dashed p-6 text-center text-xs"
              style={{ borderColor: 'var(--line)', color: 'var(--dim)' }}
            >
              Completa todas las etapas de un proyecto y evalúalo con IA para emitir tu primer certificado verificable.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {certificates.map((cert) => (
                <div
                  key={cert.id}
                  className="cq-panel flex items-center justify-between gap-4 p-4"
                >
                  <div>
                    <div
                      className="flex items-center gap-2 font-mono text-xs font-semibold"
                      style={{ color: 'var(--green)' }}
                    >
                      <span>{cert.publicCode}</span>
                      <span>·</span>
                      <span>IA {cert.aiAverageScore}/100</span>
                    </div>
                    <div className="mt-1 text-sm font-bold" style={{ color: 'var(--text)' }}>
                      {cert.title}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenCertificate(cert.publicCode)}
                    className="cq-btn-soft inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
                  >
                    Ver
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="cq-card p-6 lg:col-span-6">
          <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
            Ejecuciones Recientes
          </h2>
          <p className="mt-1 text-xs" style={{ color: 'var(--dim)' }}>
            Historial de compilaciones y pruebas en el sandbox.
          </p>

          {recentSubmissions.length === 0 ? (
            <p
              className="mt-6 rounded-xl border border-dashed p-6 text-center text-xs"
              style={{ borderColor: 'var(--line)', color: 'var(--dim)' }}
            >
              Aún no has ejecutado código en el sandbox.
            </p>
          ) : (
            <div className="mt-4 divide-y" style={{ borderColor: 'var(--line)' }}>
              {recentSubmissions.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onOpenProject(sub.projectSlug)}
                  className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition hover:opacity-85"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold" style={{ color: 'var(--text)' }}>
                      {sub.projectTitle}
                    </div>
                    <div className="truncate text-xs" style={{ color: 'var(--dim)' }}>
                      Etapa {sub.stageIndex}: {sub.stageTitle}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-mono text-xs" style={{ color: 'var(--dim)' }}>
                      {sub.executionMs} ms
                    </span>
                    <span
                      className="rounded-lg px-2 py-0.5 font-mono text-[11px] font-bold"
                      style={
                        sub.status === 'PASSED'
                          ? {
                              backgroundColor: 'color-mix(in srgb, var(--green) 16%, transparent)',
                              color: 'var(--green)',
                            }
                          : {
                              backgroundColor: 'color-mix(in srgb, var(--red) 16%, transparent)',
                              color: 'var(--red)',
                            }
                      }
                    >
                      {sub.status}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
