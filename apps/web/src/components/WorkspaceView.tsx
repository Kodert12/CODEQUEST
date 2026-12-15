import { useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  ArrowLeft,
  Play,
  Sparkles,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Lock,
  Database,
  FileCode2,
  Terminal,
  FlaskConical,
  Lightbulb,
  Award,
  Loader2,
  Table2,
  ChevronRight,
  ChevronDown,
  MessageSquareCode,
  Send,
  GraduationCap,
  BookOpen,
  Languages,
} from 'lucide-react';
import {
  api,
  type AiEvaluationResult,
  type ProjectDetail,
  type SandboxExecutionResult,
  type SqlTableResult,
  type WorkspaceFile,
} from '../lib/api';
import type { ThemeMode } from '../lib/theme';
import { getProjectReadiness, readAcademiaProgress } from '../lib/curriculumBridge';

interface WorkspaceViewProps {
  slug: string;
  theme: ThemeMode;
  onBack: () => void;
  onOpenAcademia: () => void;
  onProjectUpdated: () => void;
  onOpenCertificate: (publicCode: string) => void;
}

interface MentorChatMessage {
  role: 'user' | 'assistant';
  content: string;
  mode?: 'openai' | 'heuristic-fallback';
  model?: string;
}

const MENTOR_QUICK_PROMPTS = [
  '¿Por qué fallan mis tests?',
  'Revisa mis casos borde',
  '¿Qué me falta para aprobar esta etapa?',
  '¿Cómo puedo mejorar mi solución?',
];

function extractSeedRows(
  seedSql: string | undefined,
  tableName: string,
  schemaColumns: string[]
): SqlTableResult | null {
  if (!seedSql) return null;
  const escaped = tableName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const insertRegex = new RegExp(
    `INSERT\\s+INTO\\s+(?:["\`]?${escaped}["\`]?)\\s*(?:\\(([^)]+)\\))?\\s*VALUES\\s*([\\s\\S]*?);`,
    'gi'
  );

  const rows: unknown[][] = [];
  let columns = schemaColumns;
  let match: RegExpExecArray | null;

  while ((match = insertRegex.exec(seedSql)) !== null) {
    if (match[1]) {
      columns = match[1].split(',').map((c) => c.trim().replace(/^["`]|["`]$/g, ''));
    }
    const valuesBlock = match[2];
    let i = 0;
    while (i < valuesBlock.length) {
      if (valuesBlock[i] !== '(') {
        i++;
        continue;
      }
      i++; // skip '('
      const currentRow: unknown[] = [];
      let token = '';
      let inQuote = false;

      while (i < valuesBlock.length) {
        const ch = valuesBlock[i];
        if (inQuote) {
          if (ch === "'" && valuesBlock[i + 1] === "'") {
            token += "'";
            i += 2;
            continue;
          }
          if (ch === "'") {
            inQuote = false;
            token += ch;
            i++;
            continue;
          }
          token += ch;
          i++;
        } else {
          if (ch === "'") {
            inQuote = true;
            token += ch;
            i++;
            continue;
          }
          if (ch === ',' || ch === ')') {
            const raw = token.trim();
            if (raw.toUpperCase() === 'NULL') {
              currentRow.push(null);
            } else if (raw.startsWith("'") && raw.endsWith("'")) {
              currentRow.push(raw.slice(1, -1));
            } else if (raw !== '' && !Number.isNaN(Number(raw))) {
              currentRow.push(Number(raw));
            } else {
              currentRow.push(raw);
            }
            token = '';
            if (ch === ')') {
              i++;
              break;
            }
            i++;
            continue;
          }
          token += ch;
          i++;
        }
      }

      if (currentRow.length > 0) {
        rows.push(currentRow);
      }
    }
  }

  if (rows.length === 0) return null;
  return { columns, rows, rowCount: rows.length };
}

function renderFormattedText(text: string) {
  return text.split('\n\n').map((block, idx) => {
    const lines = block.split('\n');
    const isList = lines.every((l) => l.trim().startsWith('- ') || /^\d+\.\s/.test(l.trim()));

    const formatInline = (line: string) => {
      const parts = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
      return parts.map((p, i) => {
        if (p.startsWith('`') && p.endsWith('`')) {
          return (
            <code
              key={i}
              className="rounded bg-[#1a2232] px-1.5 py-0.5 font-mono text-[12px] text-sky-300"
            >
              {p.slice(1, -1)}
            </code>
          );
        }
        if (p.startsWith('**') && p.endsWith('**')) {
          return (
            <strong key={i} className="font-semibold text-slate-100">
              {p.slice(2, -2)}
            </strong>
          );
        }
        return p;
      });
    };

    if (isList) {
      return (
        <ul key={idx} className="space-y-1.5 pl-4 text-sm text-slate-300 list-disc">
          {lines.map((l, i) => (
            <li key={i} className="leading-relaxed">
              {formatInline(l.replace(/^(-\s+|\d+\.\s+)/, ''))}
            </li>
          ))}
        </ul>
      );
    }

    return (
      <p key={idx} className="text-sm leading-relaxed text-slate-300">
        {lines.map((l, i) => (
          <span key={i}>
            {formatInline(l)}
            {i < lines.length - 1 && <br />}
          </span>
        ))}
      </p>
    );
  });
}

export function WorkspaceView({
  slug,
  theme,
  onBack,
  onOpenAcademia,
  onProjectUpdated,
  onOpenCertificate,
}: WorkspaceViewProps) {
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loadState, setLoadState] = useState<{ slug: string; error: string } | null>(null);
  const [runError, setRunError] = useState('');
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const academiaProgress = readAcademiaProgress();
  const readiness = getProjectReadiness(slug, academiaProgress);

  const [stageIdx, setStageIdx] = useState(1);
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [activeFilePath, setActiveFilePath] = useState('');

  const [leftTab, setLeftTab] = useState<'brief' | 'schema' | 'ai' | 'mentor'>('brief');
  const [bottomTab, setBottomTab] = useState<'tests' | 'console' | 'sql'>('tests');

  const [hintsShown, setHintsShown] = useState(0);
  const [savingStatus, setSavingStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [running, setRunning] = useState(false);
  const [evaluating, setEvaluating] = useState(false);

  const [execution, setExecution] = useState<SandboxExecutionResult | null>(null);
  const [evaluation, setEvaluation] = useState<AiEvaluationResult | null>(null);
  const [certCode, setCertCode] = useState<string | null>(null);

  const [expandedSqlTables, setExpandedSqlTables] = useState<Record<string, boolean>>({});

  const [mentorHistoryByStage, setMentorHistoryByStage] = useState<
    Record<number, MentorChatMessage[]>
  >({});
  const [mentorInput, setMentorInput] = useState('');
  const [mentorLoading, setMentorLoading] = useState(false);
  const [mentorError, setMentorError] = useState('');
  const [mentorEngine, setMentorEngine] = useState<{
    mode: 'openai' | 'heuristic-fallback';
    model: string;
  } | null>(null);

  const [leftWidthPct, setLeftWidthPct] = useState(38);
  const [bottomHeightPx, setBottomHeightPx] = useState(250);

  const draftTimer = useRef<number | null>(null);
  const runActionRef = useRef<() => void>(() => {});
  const mentorScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getProject(slug)
      .then((res) => {
        if (cancelled) return;
        setProject(res.project);
        setCertCode(res.project.certificate?.publicCode || null);
        setMentorHistoryByStage({});
        setMentorEngine(null);
        setMentorError('');
        setMentorInput('');
        const firstIncomplete =
          res.project.stages.find((s) => !s.passed) || res.project.stages[0];
        if (firstIncomplete) {
          selectStageState(firstIncomplete);
        }
        setLoadState({ slug, error: '' });
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadState({
            slug,
            error: err instanceof Error ? err.message : 'Error cargando proyecto',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const loading = loadState?.slug !== slug;
  const error = loadState?.slug === slug ? loadState.error : '';

  function selectStageState(st: ProjectDetail['stages'][number]) {
    setStageIdx(st.stageIndex);
    setFiles(st.files);
    const editable = st.files.find((f) => !f.readOnly) || st.files[0];
    setActiveFilePath(editable?.path || '');
    setExecution(null);
    setEvaluation(st.aiEvaluation || null);
    setRunError('');
    setHintsShown(0);
    setSavingStatus('idle');
    setExpandedSqlTables({});
    setMentorError('');
    setLeftTab(st.aiEvaluation ? 'ai' : 'brief');
  }

  const currentStage = project?.stages.find((s) => s.stageIndex === stageIdx) || null;
  const activeFile = files.find((f) => f.path === activeFilePath) || files[0] || null;
  const stageMentorHistory = mentorHistoryByStage[stageIdx] || [];

  function updateFileContent(newContent: string) {
    if (!activeFile || activeFile.readOnly || !project) return;
    const nextFiles = files.map((f) =>
      f.path === activeFile.path ? { ...f, content: newContent } : f
    );
    setFiles(nextFiles);
    setSavingStatus('saving');

    if (draftTimer.current) window.clearTimeout(draftTimer.current);
    const targetStageIndex = stageIdx;
    draftTimer.current = window.setTimeout(() => {
      api
        .saveDraft(project.slug, targetStageIndex, nextFiles)
        .then(() => setSavingStatus('saved'))
        .catch(() => setSavingStatus('idle'));
    }, 600);
  }

  async function handleRun() {
    if (!project || !currentStage || running || evaluating) return;
    setRunning(true);
    setRunError('');
    try {
      const res = await api.runStage(project.slug, currentStage.stageIndex, files);
      setExecution(res.execution);
      setBottomTab(
        res.execution.sqlTables?.length
          ? 'sql'
          : res.execution.status === 'ERROR'
          ? 'console'
          : 'tests'
      );

      if (res.execution.status === 'PASSED') {
        setProject((prev) =>
          prev
            ? {
                ...prev,
                stages: prev.stages.map((s) =>
                  s.stageIndex === currentStage.stageIndex ? { ...s, passed: true } : s
                ),
              }
            : prev
        );
        onProjectUpdated();
      }
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Error ejecutando sandbox');
      setBottomTab('console');
    } finally {
      setRunning(false);
    }
  }

  async function handleEvaluate() {
    if (!project || !currentStage || running || evaluating) return;
    setEvaluating(true);
    setRunError('');
    try {
      const res = await api.evaluateStage(project.slug, currentStage.stageIndex, files);
      setExecution(res.execution);
      setEvaluation(res.evaluation);
      setLeftTab('ai');
      setBottomTab(res.execution.sqlTables?.length ? 'sql' : 'tests');

      if (res.certificate) {
        setCertCode(res.certificate.publicCode);
      }

      if (res.stagePassed) {
        setProject((prev) =>
          prev
            ? {
                ...prev,
                stages: prev.stages.map((s) =>
                  s.stageIndex === currentStage.stageIndex
                    ? { ...s, passed: true, aiScore: res.evaluation.score, aiEvaluation: res.evaluation }
                    : s
                ),
              }
            : prev
        );
        onProjectUpdated();
      }
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Error al evaluar con ChatGPT');
      setBottomTab('console');
    } finally {
      setEvaluating(false);
    }
  }

  async function handleReset() {
    if (!project || !currentStage) return;
    if (!window.confirm('¿Restablecer los archivos de esta etapa a su estado inicial?')) return;
    const res = await api.resetStage(project.slug, currentStage.stageIndex);
    setFiles(res.files);
    setExecution(null);
    setSavingStatus('saved');
  }

  async function handleAskMentor(promptText?: string) {
    if (!project || !currentStage || mentorLoading) return;
    const question = (promptText ?? mentorInput).trim();
    if (!question) return;

    const targetStageIndex = currentStage.stageIndex;
    const priorHistory = (mentorHistoryByStage[targetStageIndex] || []).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    if (promptText === undefined) {
      setMentorInput('');
    }
    setMentorError('');
    setMentorLoading(true);
    setMentorHistoryByStage((prev) => ({
      ...prev,
      [targetStageIndex]: [...(prev[targetStageIndex] || []), { role: 'user', content: question }],
    }));

    window.requestAnimationFrame(() => {
      mentorScrollRef.current?.scrollTo({
        top: mentorScrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    });

    try {
      const res = await api.askMentor(project.slug, targetStageIndex, {
        files,
        question,
        history: priorHistory,
        latestExecution: execution,
      });
      setMentorEngine({ mode: res.mentor.mode, model: res.mentor.model });
      setMentorHistoryByStage((prev) => ({
        ...prev,
        [targetStageIndex]: [
          ...(prev[targetStageIndex] || []),
          {
            role: 'assistant',
            content: res.mentor.reply,
            mode: res.mentor.mode,
            model: res.mentor.model,
          },
        ],
      }));
      window.requestAnimationFrame(() => {
        mentorScrollRef.current?.scrollTo({
          top: mentorScrollRef.current.scrollHeight,
          behavior: 'smooth',
        });
      });
    } catch (err) {
      setMentorError(err instanceof Error ? err.message : 'No se pudo consultar al Mentor IA');
    } finally {
      setMentorLoading(false);
    }
  }

  useEffect(() => {
    runActionRef.current = handleRun;
  });

  function startHorizontalResize(e: React.MouseEvent) {
    e.preventDefault();
    const startX = e.clientX;
    const startPct = leftWidthPct;
    const onMove = (ev: MouseEvent) => {
      const deltaPct = ((ev.clientX - startX) / window.innerWidth) * 100;
      setLeftWidthPct(Math.max(26, Math.min(58, startPct + deltaPct)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  function startVerticalResize(e: React.MouseEvent) {
    e.preventDefault();
    const startY = e.clientY;
    const startH = bottomHeightPx;
    const onMove = (ev: MouseEvent) => {
      const delta = startY - ev.clientY;
      setBottomHeightPx(Math.max(150, Math.min(480, startH + delta)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center text-sm text-slate-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Cargando workspace del proyecto...
      </div>
    );
  }

  if (error || !project || !currentStage) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-sm text-rose-300">{error || 'Proyecto no disponible'}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 rounded-lg border border-white/10 bg-[#111620] px-4 py-2 text-xs text-slate-200"
        >
          Volver a proyectos
        </button>
      </div>
    );
  }

  const nextStage = project.stages.find((s) => s.stageIndex === stageIdx + 1);

  return (
    <div
      className="flex h-[calc(100vh-4rem)] flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg)' }}
    >
      {/* Workspace Subheader */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0f131b] px-4 py-2">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#161c28] px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Proyectos
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-semibold text-sky-400">
                {project.track}
              </span>
              <span className="truncate text-sm font-semibold text-slate-100">{project.title}</span>
            </div>
          </div>
        </div>

        {/* Stage Stepper */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {project.stages.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => selectStageState(st)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                st.stageIndex === stageIdx
                  ? 'bg-[#1f293b] text-slate-100 ring-1 ring-white/15'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
              }`}
            >
              {st.passed ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <span className="font-mono text-[11px] text-slate-500">0{st.stageIndex}</span>
              )}
              <span className="hidden sm:inline">{st.title}</span>
              <span className="sm:hidden">Etapa {st.stageIndex}</span>
            </button>
          ))}
        </div>

        {/* Certificate Quick Link */}
        <div className="flex items-center gap-2">
          {certCode && (
            <button
              type="button"
              onClick={() => onOpenCertificate(certCode)}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
            >
              <Award className="h-3.5 w-3.5" />
              Ver Certificado
            </button>
          )}
        </div>
      </div>

      {/* Main Resizable Split Layout */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* LEFT PANE: Brief / SQL Schema / ChatGPT Review */}
        <aside
          className="flex min-h-0 flex-col border-b border-white/10 bg-[#10151f] lg:border-b-0 lg:border-r"
          style={{ width: window.innerWidth >= 1024 ? `${leftWidthPct}%` : '100%' }}
        >
          {/* Left Tabs */}
          <div className="flex overflow-x-auto border-b border-white/10 bg-[#0d1119] px-2 pt-2">
            <button
              type="button"
              onClick={() => setLeftTab('brief')}
              className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition ${
                leftTab === 'brief'
                  ? 'border-sky-400 text-slate-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Enunciado
            </button>

            {currentStage.sqlSchema && (
              <button
                type="button"
                onClick={() => setLeftTab('schema')}
                className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition ${
                  leftTab === 'schema'
                    ? 'border-sky-400 text-slate-100'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Database className="h-3.5 w-3.5" />
                Esquema SQL
              </button>
            )}

            <button
              type="button"
              onClick={() => setLeftTab('ai')}
              className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition ${
                leftTab === 'ai'
                  ? 'border-emerald-400 text-slate-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              Code Review IA
              {evaluation && (
                <span className="ml-1 rounded bg-white/10 px-1.5 py-0.2 font-mono text-[10px]">
                  {evaluation.score}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setLeftTab('mentor')}
              className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition ${
                leftTab === 'mentor'
                  ? 'border-sky-400 text-slate-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <MessageSquareCode className="h-3.5 w-3.5 text-sky-400" />
              Mentor IA
              {stageMentorHistory.length > 0 && (
                <span className="ml-1 rounded bg-white/10 px-1.5 py-0.2 font-mono text-[10px]">
                  {stageMentorHistory.length}
                </span>
              )}
            </button>
          </div>

          {/* Left Pane Body */}
          <div
            className={
              leftTab === 'mentor'
                ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
                : 'flex-1 overflow-y-auto p-5'
            }
          >
            {leftTab === 'brief' && (
              <div className="space-y-5">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-sky-400">
                    Etapa {currentStage.stageIndex} de {project.stages.length}
                  </span>
                  <h2 className="mt-1 text-lg font-semibold text-slate-100">
                    {currentStage.title}
                  </h2>
                </div>

                <div className="space-y-3">{renderFormattedText(currentStage.briefMarkdown)}</div>

                <div className="rounded-lg border border-white/10 bg-[#0b0e14] p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Criterios de aceptación
                  </h3>
                  <ul className="mt-2.5 space-y-2">
                    {currentStage.objectives.map((obj, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-slate-300">
                        <CheckCircle2
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            currentStage.passed ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        />
                        <span>{obj}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {currentStage.hints.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-400">Pistas técnicas</span>
                      {hintsShown < currentStage.hints.length && (
                        <button
                          type="button"
                          onClick={() => setHintsShown((n) => n + 1)}
                          className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#161c28] px-2.5 py-1 text-xs font-medium text-amber-300 hover:border-amber-400/50"
                        >
                          <Lightbulb className="h-3.5 w-3.5" />
                          Mostrar pista ({hintsShown}/{currentStage.hints.length})
                        </button>
                      )}
                    </div>

                    {currentStage.hints.slice(0, hintsShown).map((h, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-relaxed text-amber-200/90"
                      >
                        <strong className="mr-1 font-mono text-amber-300">#{i + 1}</strong>
                        {h}
                      </div>
                    ))}
                  </div>
                )}

                {readiness.bridge && (
                  <div className="rounded-xl border border-violet-400/25 bg-[#0f1324] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setBridgeOpen((o) => !o)}
                      className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-white/[0.03]"
                    >
                      <div className="flex items-center gap-2">
                        <GraduationCap className="h-4 w-4 text-violet-300 shrink-0" />
                        <div>
                          <div className="text-xs font-bold text-slate-100">
                            Puente desde Academia · Base recomendada
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {readiness.bridge.recommendedLevel} · {readiness.completedCount}/{readiness.totalCount} lecciones · Mate + Inglés
                          </div>
                        </div>
                      </div>
                      {bridgeOpen ? (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      )}
                    </button>

                    {bridgeOpen && (
                      <div className="space-y-4 border-t border-white/10 px-4 py-3.5 text-xs">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-violet-300">
                              <BookOpen className="h-3.5 w-3.5" />
                              Lecciones de la Academia aplicadas aquí
                            </span>
                            <button
                              type="button"
                              onClick={onOpenAcademia}
                              className="rounded-md bg-violet-500/20 px-2 py-0.5 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/30"
                            >
                              Repasar en Academia →
                            </button>
                          </div>
                          <ul className="mt-2 space-y-1.5">
                            {readiness.bridge.academiaLessons.map((lesson) => {
                              const done = academiaProgress.completedIds.has(lesson.id);
                              return (
                                <li key={lesson.id} className="flex items-center gap-2 text-slate-300">
                                  <CheckCircle2
                                    className={`h-3.5 w-3.5 shrink-0 ${
                                      done ? 'text-emerald-400' : 'text-slate-600'
                                    }`}
                                  />
                                  <span className="font-mono text-[10px] text-slate-500">
                                    N{lesson.level}
                                  </span>
                                  <span>{lesson.title}</span>
                                </li>
                              );
                            })}
                          </ul>
                        </div>

                        <div>
                          <div className="font-semibold text-emerald-300">
                            Lógica y Matemáticas aplicadas
                          </div>
                          <ul className="mt-1.5 space-y-1 list-disc pl-4 text-slate-300">
                            {readiness.bridge.mathLogicFocus.map((item, i) => (
                              <li key={i} className="leading-relaxed">
                                {item}
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div>
                          <div className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                            <Languages className="h-3.5 w-3.5" />
                            Glosario de Inglés técnico del reto
                          </div>
                          <div className="mt-1.5 space-y-1.5">
                            {readiness.bridge.englishGlossary.map((g) => (
                              <div
                                key={g.term}
                                className="rounded-lg border border-white/10 bg-[#0a0d18] px-2.5 py-1.5"
                              >
                                <code className="font-mono text-[11px] font-semibold text-violet-200">
                                  {g.term}
                                </code>
                                <span className="ml-2 text-slate-300">{g.meaning}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {currentStage.passed && nextStage && (
                  <button
                    type="button"
                    onClick={() => selectStageState(nextStage)}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    Siguiente etapa: {nextStage.title}
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            {leftTab === 'schema' && currentStage.sqlSchema && (
              <div className="space-y-4">
                <p className="text-xs text-slate-400">
                  Tablas y relaciones activas en el sandbox SQLite. Al ejecutar tu consulta verás los datos actualizados en vivo.
                </p>
                {currentStage.sqlSchema.tables.map((tbl) => {
                  const live = execution?.sqlLiveTables?.[tbl.name];
                  const sample = extractSeedRows(
                    currentStage.sqlSchema?.seedSql,
                    tbl.name,
                    tbl.columns.map((c) => c.name)
                  );
                  const tableRowsData = live || sample;
                  const isExpanded = Boolean(expandedSqlTables[tbl.name]);

                  return (
                    <div
                      key={tbl.name}
                      className="overflow-hidden rounded-lg border border-white/10 bg-[#0b0e14]"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#151b26] px-3 py-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-xs font-semibold text-sky-300">
                            {tbl.name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">
                            {tbl.columns.length} cols
                            {tableRowsData ? ` · ${tableRowsData.rowCount} filas` : ''}
                          </span>
                        </div>

                        {tableRowsData && tableRowsData.rows.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSqlTables((prev) => ({
                                ...prev,
                                [tbl.name]: !prev[tbl.name],
                              }))
                            }
                            className="inline-flex shrink-0 items-center gap-1 rounded border border-white/10 bg-[#0b0e14] px-2 py-0.5 font-mono text-[11px] text-slate-300 transition hover:border-sky-400/50 hover:text-sky-300"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3 w-3 text-sky-400" />
                            ) : (
                              <ChevronRight className="h-3 w-3 text-slate-400" />
                            )}
                            {isExpanded ? 'Ocultar filas' : 'Ver filas'}
                          </button>
                        )}
                      </div>

                      <div className="divide-y divide-white/5 px-3 py-1.5 text-xs">
                        {tbl.columns.map((col) => (
                          <div key={col.name} className="flex items-center justify-between py-1">
                            <div className="flex items-center gap-2 font-mono text-slate-200">
                              <span>{col.name}</span>
                              {col.pk && (
                                <span className="rounded bg-amber-500/15 px-1 text-[10px] text-amber-300">
                                  PK
                                </span>
                              )}
                              {col.fk && (
                                <span className="rounded bg-sky-500/15 px-1 text-[10px] text-sky-300">
                                  FK → {col.fk}
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-[11px] text-slate-500">{col.type}</span>
                          </div>
                        ))}
                      </div>

                      {isExpanded && tableRowsData && tableRowsData.rows.length > 0 && (
                        <div className="border-t border-white/10 bg-[#0d121b]">
                          <div className="flex items-center justify-between border-b border-white/5 px-3 py-1.5 text-[10px] font-mono text-slate-400">
                            <span>
                              {live ? 'Datos en vivo del sandbox' : 'Filas iniciales (seed)'}
                            </span>
                            <span className={live ? 'text-emerald-400' : 'text-slate-500'}>
                              {tableRowsData.rows.length} registros
                            </span>
                          </div>
                          <div className="max-h-56 overflow-auto">
                            <table className="w-full text-left font-mono text-[11px]">
                              <thead className="sticky top-0 bg-[#151b26] text-slate-300">
                                <tr>
                                  {tableRowsData.columns.map((colName) => (
                                    <th
                                      key={colName}
                                      className="border-b border-white/10 px-2.5 py-1.5 font-semibold whitespace-nowrap"
                                    >
                                      {colName}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/5 text-slate-300">
                                {tableRowsData.rows.map((row, rIdx) => (
                                  <tr key={rIdx} className="hover:bg-white/[0.02]">
                                    {row.map((cell, cIdx) => (
                                      <td
                                        key={cIdx}
                                        className="px-2.5 py-1.5 whitespace-nowrap"
                                      >
                                        {cell === null ? (
                                          <span className="italic text-slate-500">NULL</span>
                                        ) : (
                                          String(cell)
                                        )}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {leftTab === 'ai' && (
              <div className="space-y-4">
                {!evaluation ? (
                  <div className="rounded-xl border border-dashed border-white/10 bg-[#0b0e14] p-6 text-center">
                    <Sparkles className="mx-auto h-6 w-6 text-emerald-400" />
                    <h3 className="mt-2 text-sm font-semibold text-slate-200">
                      Evaluación Inteligente con ChatGPT
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      Haz clic en <strong>Evaluar con IA</strong> para analizar la rúbrica de calidad, casos borde y observaciones técnicas de tu solución.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0b0e14] p-4">
                      <div>
                        <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                          {evaluation.mode === 'openai' ? `ChatGPT · ${evaluation.model}` : 'Analizador Estático Local'}
                        </div>
                        <div
                          className={`mt-1 text-sm font-bold ${
                            evaluation.verdict === 'NEEDS_REVISION'
                              ? 'text-amber-300'
                              : 'text-emerald-400'
                          }`}
                        >
                          {evaluation.verdict === 'APPROVED'
                            ? 'APROBADO'
                            : evaluation.verdict === 'ALTERNATIVE_VALID'
                            ? 'SOLUCIÓN ALTERNATIVA VÁLIDA'
                            : 'REQUIERE REVISIÓN'}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-slate-500">Score</div>
                        <div className="font-mono text-2xl font-bold text-slate-100">
                          {evaluation.score}
                          <span className="text-xs font-normal text-slate-500">/100</span>
                        </div>
                      </div>
                    </div>

                    <p className="text-sm leading-relaxed text-slate-200">{evaluation.summary}</p>

                    {evaluation.rootCause && (
                      <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-3.5">
                        <div className="text-xs font-semibold text-rose-300">Causa raíz detectada</div>
                        <p className="mt-1 text-xs leading-relaxed text-rose-100/90">
                          {evaluation.rootCause}
                        </p>
                      </div>
                    )}

                    {evaluation.nextHint && (
                      <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3.5">
                        <div className="text-xs font-semibold text-amber-300">Siguiente paso recomendado</div>
                        <p className="mt-1 text-xs leading-relaxed text-amber-100/90">
                          {evaluation.nextHint}
                        </p>
                      </div>
                    )}

                    {evaluation.strengths.length > 0 && (
                      <div className="rounded-lg border border-white/10 bg-[#0b0e14] p-3.5">
                        <div className="text-xs font-semibold text-emerald-400">Fortalezas</div>
                        <ul className="mt-2 space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                          {evaluation.strengths.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {evaluation.improvements.length > 0 && (
                      <div className="rounded-lg border border-white/10 bg-[#0b0e14] p-3.5">
                        <div className="text-xs font-semibold text-sky-400">Oportunidades de mejora</div>
                        <ul className="mt-2 space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                          {evaluation.improvements.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {evaluation.complexityNote && (
                      <div className="text-xs text-slate-400">
                        <strong className="text-slate-300">Diseño / Complejidad:</strong>{' '}
                        {evaluation.complexityNote}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {leftTab === 'mentor' && (
              <div className="flex min-h-0 flex-1 flex-col">
                {/* Mentor Header Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0b0e14] px-4 py-2.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-100">
                        Mentor Técnico · Etapa {currentStage.stageIndex}
                      </span>
                      {mentorEngine ? (
                        <span
                          className={`rounded px-2 py-0.5 font-mono text-[10px] font-medium ${
                            mentorEngine.mode === 'openai'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {mentorEngine.mode === 'openai'
                            ? `ChatGPT · ${mentorEngine.model}`
                            : 'Asistente Local'}
                        </span>
                      ) : (
                        <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[10px] text-slate-400">
                          ChatGPT / Asistente Local
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                      {execution
                        ? `Contexto: ${execution.testsPassed}/${execution.testsTotal} tests (${execution.status})`
                        : `Contexto: ${files.length} archivo(s) del editor`}
                    </p>
                  </div>
                </div>

                {/* Chat Messages */}
                <div ref={mentorScrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
                  {stageMentorHistory.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 bg-[#0b0e14] p-5 text-center">
                      <MessageSquareCode className="mx-auto h-6 w-6 text-sky-400" />
                      <h3 className="mt-2 text-sm font-semibold text-slate-200">
                        Pregunta sobre tu código o errores de tests
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        El Mentor IA analiza tus archivos actuales y la última ejecución del sandbox para darte guía paso a paso sin arruinar el reto.
                      </p>
                    </div>
                  ) : (
                    stageMentorHistory.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`flex flex-col ${
                          msg.role === 'user' ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div
                          className={`max-w-[92%] rounded-xl px-3.5 py-2.5 ${
                            msg.role === 'user'
                              ? 'border border-sky-500/25 bg-[#152236] text-xs leading-relaxed text-slate-100'
                              : 'border border-white/10 bg-[#0b0e14] text-slate-200'
                          }`}
                        >
                          {msg.role === 'assistant' && (
                            <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider">
                              <span
                                className={
                                  msg.mode === 'openai' ? 'text-emerald-400' : 'text-amber-300'
                                }
                              >
                                {msg.mode === 'openai' ? 'ChatGPT' : 'Asistente Local'}
                              </span>
                              {msg.model && msg.mode === 'openai' && (
                                <span className="text-slate-500">· {msg.model}</span>
                              )}
                            </div>
                          )}
                          {msg.role === 'user' ? (
                            <p className="whitespace-pre-wrap">{msg.content}</p>
                          ) : (
                            <div className="space-y-2">{renderFormattedText(msg.content)}</div>
                          )}
                        </div>
                      </div>
                    ))
                  )}

                  {mentorLoading && (
                    <div className="flex items-start">
                      <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#0b0e14] px-3.5 py-2.5 text-xs text-slate-400">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                        Analizando tus archivos y resultados...
                      </div>
                    </div>
                  )}

                  {mentorError && (
                    <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-200">
                      {mentorError}
                    </div>
                  )}
                </div>

                {/* Quick Chips + Input Composer */}
                <div className="space-y-2.5 border-t border-white/10 bg-[#0d1119] p-3">
                  <div className="flex flex-wrap gap-1.5">
                    {MENTOR_QUICK_PROMPTS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        disabled={mentorLoading}
                        onClick={() => handleAskMentor(chip)}
                        className="rounded-md border border-white/10 bg-[#151b26] px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-sky-400/50 hover:text-sky-300 disabled:opacity-50"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAskMentor();
                    }}
                    className="flex items-end gap-2"
                  >
                    <textarea
                      rows={2}
                      value={mentorInput}
                      onChange={(e) => setMentorInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleAskMentor();
                        }
                      }}
                      placeholder="Escribe tu duda sobre el código o los tests... (Enter para enviar)"
                      className="min-h-[44px] flex-1 resize-none rounded-lg border border-white/10 bg-[#0b0e14] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      disabled={mentorLoading || !mentorInput.trim()}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
                    >
                      {mentorLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Enviar
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Horizontal Resize Handle */}
        <div
          onMouseDown={startHorizontalResize}
          className="hidden w-1.5 cursor-col-resize bg-transparent transition hover:bg-sky-500/40 lg:block"
          title="Arrastra para redimensionar"
        />

        {/* RIGHT PANE: Multi-file Monaco Editor + Test/Console Drawer */}
        <section className="flex min-h-0 flex-1 flex-col">
          {/* File Tabs & Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0f131b] px-3 py-1.5">
            <div className="flex items-center gap-1 overflow-x-auto">
              {files.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setActiveFilePath(f.path)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-xs transition ${
                    f.path === activeFile?.path
                      ? 'bg-[#1a2232] text-slate-100'
                      : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                  }`}
                >
                  {f.readOnly && <Lock className="h-3 w-3 text-slate-500" />}
                  {f.path}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden font-mono text-[11px] text-slate-500 sm:inline">
                {savingStatus === 'saving'
                  ? 'Guardando...'
                  : savingStatus === 'saved'
                  ? 'Guardado'
                  : 'Ctrl+Enter para ejecutar'}
              </span>

              <button
                type="button"
                onClick={handleReset}
                title="Reiniciar archivos de esta etapa"
                className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#161c28] px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Reiniciar</span>
              </button>

              <button
                type="button"
                onClick={handleRun}
                disabled={running || evaluating}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#1b2434] px-3 py-1.5 text-xs font-semibold text-slate-100 transition hover:bg-[#232f44] disabled:opacity-50"
              >
                {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 text-sky-400" />}
                Ejecutar Tests
              </button>

              <button
                type="button"
                onClick={handleEvaluate}
                disabled={running || evaluating}
                className="cq-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
              >
                {evaluating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Evaluar con IA
              </button>
            </div>
          </div>

          {/* Monaco Editor */}
          <div className="relative min-h-[220px] flex-1 bg-[#0d1117]">
            {activeFile?.readOnly && (
              <div className="border-b border-amber-500/20 bg-amber-500/5 px-4 py-1 text-[11px] text-amber-300">
                Archivo de referencia de solo lectura (proporcionado por la etapa anterior).
              </div>
            )}
            <Editor
              height="100%"
              language={activeFile?.language || 'plaintext'}
              theme={theme === 'light' ? 'vs' : 'vs-dark'}
              value={activeFile?.content || ''}
              onChange={(val) => updateFileContent(val ?? '')}
              onMount={(editor, monaco) => {
                editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
                  runActionRef.current();
                });
              }}
              options={{
                readOnly: Boolean(activeFile?.readOnly),
                fontSize: 14,
                fontFamily: "'JetBrains Mono', monospace",
                fontLigatures: true,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                automaticLayout: true,
                tabSize: 4,
                padding: { top: 14, bottom: 14 },
                smoothScrolling: true,
              }}
            />
          </div>

          {/* Vertical Resize Handle */}
          <div
            onMouseDown={startVerticalResize}
            className="h-1.5 cursor-row-resize border-t border-white/10 bg-[#0f131b] transition hover:bg-sky-500/40"
            title="Arrastra para ajustar consola"
          />

          {/* Bottom Console & Tests Drawer */}
          <div
            className="flex flex-col overflow-hidden bg-[#0e131c]"
            style={{ height: `${bottomHeightPx}px` }}
          >
            <div className="flex items-center justify-between border-b border-white/10 bg-[#0b0e14] px-3">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setBottomTab('tests')}
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium ${
                    bottomTab === 'tests'
                      ? 'border-sky-400 text-slate-100'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  Unit Tests
                  {execution && (
                    <span
                      className={`rounded px-1.5 py-0.2 font-mono text-[10px] ${
                        execution.status === 'PASSED'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {execution.testsPassed}/{execution.testsTotal}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setBottomTab('console')}
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium ${
                    bottomTab === 'console'
                      ? 'border-sky-400 text-slate-100'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" />
                  Consola
                </button>

                {project.track === 'SQL' && (
                  <button
                    type="button"
                    onClick={() => setBottomTab('sql')}
                    className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium ${
                      bottomTab === 'sql'
                        ? 'border-sky-400 text-slate-100'
                        : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Table2 className="h-3.5 w-3.5" />
                    Tabla SQL
                  </button>
                )}
              </div>

              {execution && (
                <span className="font-mono text-[11px] text-slate-500">
                  {execution.executionMs} ms · {execution.sandboxEngine}
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3.5">
              {bottomTab === 'tests' && (
                <div className="space-y-2">
                  {(execution ? execution.tests : currentStage.tests.map((t) => ({ ...t, passed: undefined }))).map(
                    (t) => (
                      <div
                        key={t.id}
                        className="rounded-lg border border-white/10 bg-[#121824] px-3.5 py-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {t.passed === true ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            ) : t.passed === false ? (
                              <XCircle className="h-4 w-4 text-rose-400" />
                            ) : (
                              <span className="h-2.5 w-2.5 rounded-full bg-slate-600" />
                            )}
                            <span className="text-xs font-semibold text-slate-200">{t.name}</span>
                          </div>
                          <span className="font-mono text-[10px] text-slate-500">
                            {t.visible ? 'VISIBLE' : 'OCULTO'}
                          </span>
                        </div>
                        <p className="mt-1 pl-6 text-xs text-slate-400">{t.description}</p>
                        {'error' in t && t.error && (
                          <pre className="mt-2 ml-6 overflow-x-auto rounded border border-rose-500/20 bg-rose-500/10 p-2 font-mono text-[11px] text-rose-200">
                            {t.error}
                          </pre>
                        )}
                      </div>
                    )
                  )}
                </div>
              )}

              {bottomTab === 'console' && (
                <div className="space-y-2 font-mono text-xs">
                  {runError && (
                    <pre className="whitespace-pre-wrap rounded-lg border border-rose-500/25 bg-rose-500/10 p-3 text-rose-200">
                      {runError}
                    </pre>
                  )}
                  {!execution && !runError ? (
                    <p className="text-slate-500">
                      Ejecuta tus pruebas para ver la salida estándar y errores de compilación.
                    </p>
                  ) : execution ? (
                    <>
                      {execution.stdout && (
                        <pre className="whitespace-pre-wrap rounded-lg border border-white/10 bg-[#0b0e14] p-3 text-slate-200">
                          {execution.stdout}
                        </pre>
                      )}
                      {execution.stderr && (
                        <pre className="whitespace-pre-wrap rounded-lg border border-rose-500/25 bg-rose-500/10 p-3 text-rose-200">
                          {execution.stderr}
                        </pre>
                      )}
                      {!execution.stdout && !execution.stderr && !runError && (
                        <p className="text-slate-500">(sin salida en consola)</p>
                      )}
                    </>
                  ) : null}
                </div>
              )}

              {bottomTab === 'sql' && (
                <div>
                  {!execution?.sqlTables?.length ? (
                    <p className="font-mono text-xs text-slate-500">
                      {execution?.stderr || 'Ejecuta tu consulta SQL para inspeccionar las filas devueltas.'}
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {execution.sqlTables.map((tbl, idx) => (
                        <div key={idx} className="overflow-x-auto rounded-lg border border-white/10">
                          <table className="w-full text-left font-mono text-xs">
                            <thead className="bg-[#161d2b] text-slate-300">
                              <tr>
                                {tbl.columns.map((c) => (
                                  <th key={c} className="border-b border-white/10 px-3 py-2 font-semibold">
                                    {c}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5 bg-[#0b0e14] text-slate-200">
                              {tbl.rows.map((row, rIdx) => (
                                <tr key={rIdx} className="hover:bg-white/[0.02]">
                                  {row.map((val, cIdx) => (
                                    <td key={cIdx} className="px-3 py-1.5">
                                      {val === null ? (
                                        <span className="text-slate-500 italic">NULL</span>
                                      ) : (
                                        String(val)
                                      )}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
