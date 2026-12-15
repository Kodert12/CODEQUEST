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
} from 'lucide-react';
import { api, type ProfileOverview, type User } from '../lib/api';

interface ProfileViewProps {
  overview: ProfileOverview;
  onOpenProject: (slug: string) => void;
  onOpenCertificate: (publicCode: string) => void;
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
  onUpgradeAccount,
  onUserUpdated,
}: ProfileViewProps) {
  const { user, stats, skillTree, activity, certificates, recentSubmissions } = overview;
  const heatmap = buildHeatmapDays(activity);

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
      <section className="rounded-xl border border-white/10 bg-[#111620] p-6">
        {editing ? (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-slate-100">Editar perfil</h2>
                <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-xs text-slate-400">
                  @{user.handle}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cancelEdit}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#161c28] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white disabled:opacity-50"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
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
              <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {saveError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Nombre visible
                </label>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={80}
                  placeholder="Tu nombre"
                  className="w-full rounded-lg border border-white/10 bg-[#0b0e14] px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Biografía técnica
                </label>
                <input
                  type="text"
                  value={draftBio}
                  onChange={(e) => setDraftBio(e.target.value)}
                  maxLength={220}
                  placeholder="Ej. Backend Engineer · SQL & Java"
                  className="w-full rounded-lg border border-white/10 bg-[#0b0e14] px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-400"
                />
              </div>
            </div>
          </form>
        ) : (
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-100">{user.name}</h1>
                <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-xs text-slate-400">
                  @{user.handle}
                </span>
                {user.isGuest && (
                  <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-300">
                    Sesión Invitado
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-400">
                {user.bio || 'Sin biografía técnica configurada.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={startEdit}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#161c28] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-sky-400 hover:text-white"
              >
                <Pencil className="h-3.5 w-3.5 text-sky-400" />
                Editar perfil
              </button>

              {user.isGuest && (
                <button
                  type="button"
                  onClick={onUpgradeAccount}
                  className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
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
        <div className="rounded-xl border border-white/10 bg-[#111620] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Flame className="h-4 w-4 text-amber-400" />
            Racha actual
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">
            {stats.streak} <span className="text-xs font-normal text-slate-400">días</span>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#111620] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            Etapas aprobadas
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">
            {stats.passedStages}
            <span className="text-sm font-normal text-slate-500">/{stats.totalStages}</span>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#111620] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Terminal className="h-4 w-4 text-sky-400" />
            Ejecuciones Sandbox
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">{stats.totalRuns}</div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#111620] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Cpu className="h-4 w-4 text-sky-400" />
            Score IA promedio
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">
            {stats.avgAiScore !== null ? `${stats.avgAiScore}/100` : '—'}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#111620] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Award className="h-4 w-4 text-emerald-400" />
            Certificados
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">
            {stats.certificatesCount}
          </div>
        </div>
      </section>

      {/* Heatmap + Skill Tree */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Skill Tree */}
        <section className="rounded-xl border border-white/10 bg-[#111620] p-6 lg:col-span-6">
          <h2 className="text-base font-semibold text-slate-100">Skill Tree Técnico</h2>
          <p className="mt-1 text-xs text-slate-400">
            Dominio real medido por proyectos aprobados y calificación del Code Review IA.
          </p>

          <div className="mt-5 space-y-4">
            {skillTree.map((skill) => (
              <div key={skill.tag}>
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-200">{skill.tag}</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {skill.tracks.join(' · ')}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    {skill.avgAiScore !== null && (
                      <span className="text-sky-400">IA {skill.avgAiScore}</span>
                    )}
                    <span className="text-slate-300">{skill.masteryPercent}%</span>
                  </div>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#0b0e14]">
                  <div
                    className={`h-full transition-all ${
                      skill.masteryPercent === 100 ? 'bg-emerald-400' : 'bg-sky-400'
                    }`}
                    style={{ width: `${skill.masteryPercent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Activity Heatmap */}
        <section className="rounded-xl border border-white/10 bg-[#111620] p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Actividad en Sandbox (24 semanas)</h2>
              <p className="mt-1 text-xs text-slate-400">Cada celda representa un día de práctica técnica.</p>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <div className="grid grid-flow-col grid-rows-7 gap-1.5">
              {heatmap.map((d) => {
                const level =
                  d.runs === 0
                    ? 'bg-[#171d29]'
                    : d.passed > 0 && d.runs >= 4
                    ? 'bg-emerald-400'
                    : d.passed > 0
                    ? 'bg-emerald-500/70'
                    : 'bg-sky-500/45';
                return (
                  <div
                    key={d.date}
                    title={`${d.date}: ${d.runs} ejecuciones (${d.passed} aprobadas)`}
                    className={`h-3.5 w-3.5 rounded-[3px] ${level}`}
                  />
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-end gap-2 text-[11px] text-slate-500">
            <span>Menos</span>
            <span className="h-3 w-3 rounded-[2px] bg-[#171d29]" />
            <span className="h-3 w-3 rounded-[2px] bg-sky-500/45" />
            <span className="h-3 w-3 rounded-[2px] bg-emerald-500/70" />
            <span className="h-3 w-3 rounded-[2px] bg-emerald-400" />
            <span>Más</span>
          </div>
        </section>
      </div>

      {/* Certificates + Recent Runs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-white/10 bg-[#111620] p-6 lg:col-span-6">
          <h2 className="text-base font-semibold text-slate-100">Certificados Verificables</h2>
          <p className="mt-1 text-xs text-slate-400">
            Incluyen enlace público y snapshot de tu código aprobado.
          </p>

          {certificates.length === 0 ? (
            <p className="mt-6 rounded-lg border border-dashed border-white/10 p-6 text-center text-xs text-slate-500">
              Completa todas las etapas de un proyecto y evalúalo con IA para emitir tu primer certificado verificable.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {certificates.map((cert) => (
                <div
                  key={cert.id}
                  className="flex items-center justify-between gap-4 rounded-lg border border-white/10 bg-[#0b0e14] p-4"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
                      <span>{cert.publicCode}</span>
                      <span>·</span>
                      <span>IA {cert.aiAverageScore}/100</span>
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-100">{cert.title}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenCertificate(cert.publicCode)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#161c28] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-400"
                  >
                    Ver
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-white/10 bg-[#111620] p-6 lg:col-span-6">
          <h2 className="text-base font-semibold text-slate-100">Ejecuciones Recientes</h2>
          <p className="mt-1 text-xs text-slate-400">Historial de compilaciones y pruebas en el sandbox.</p>

          {recentSubmissions.length === 0 ? (
            <p className="mt-6 rounded-lg border border-dashed border-white/10 p-6 text-center text-xs text-slate-500">
              Aún no has ejecutado código en el sandbox.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-white/5">
              {recentSubmissions.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onOpenProject(sub.projectSlug)}
                  className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition hover:bg-white/[0.02]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-slate-200">
                      {sub.projectTitle}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      Etapa {sub.stageIndex}: {sub.stageTitle}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-mono text-xs text-slate-500">{sub.executionMs} ms</span>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        sub.status === 'PASSED'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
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
