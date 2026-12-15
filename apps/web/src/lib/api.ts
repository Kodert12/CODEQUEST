export type Track = 'SQL' | 'PYTHON' | 'JAVA';

export interface User {
  id: string;
  email: string | null;
  name: string;
  handle: string;
  isGuest: boolean;
  bio: string;
}

export interface WorkspaceFile {
  path: string;
  content: string;
  language: string;
  readOnly?: boolean;
}

export interface SqlSchemaSpec {
  seedSql: string;
  tables: Array<{
    name: string;
    columns: Array<{ name: string; type: string; pk?: boolean; fk?: string }>;
  }>;
}

export interface MaskedTest {
  id: string;
  name: string;
  description: string;
  visible: boolean;
}

export interface TestCaseResult extends MaskedTest {
  passed: boolean;
  expected?: string;
  actual?: string;
  error?: string;
}

export interface SqlTableResult {
  columns: string[];
  rows: unknown[][];
  rowCount: number;
}

export interface SandboxExecutionResult {
  status: 'PASSED' | 'FAILED' | 'ERROR';
  stdout: string;
  stderr: string;
  executionMs: number;
  tests: TestCaseResult[];
  testsPassed: number;
  testsTotal: number;
  sqlTables?: SqlTableResult[];
  sqlLiveTables?: Record<string, SqlTableResult>;
  sandboxEngine: string;
}

export interface AiEvaluationResult {
  mode: 'openai' | 'heuristic-fallback';
  model: string;
  verdict: 'APPROVED' | 'ALTERNATIVE_VALID' | 'NEEDS_REVISION';
  score: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  rootCause?: string;
  nextHint?: string;
  complexityNote?: string;
}

export interface ProjectSummary {
  id: string;
  slug: string;
  track: Track;
  title: string;
  subtitle: string;
  description: string;
  difficulty: 'FOUNDATION' | 'INTERMEDIATE' | 'ADVANCED' | 'BOSS';
  isBoss: boolean;
  skillTags: string[];
  estimatedMinutes: number;
  orderIndex: number;
  stagesCount: number;
  passedStagesCount: number;
  stages: Array<{
    id: string;
    stageIndex: number;
    title: string;
    passed: boolean;
    aiScore: number | null;
  }>;
  certificate: { publicCode: string; aiAverageScore: number } | null;
}

export interface ProjectStageDetail {
  id: string;
  stageIndex: number;
  title: string;
  briefMarkdown: string;
  objectives: string[];
  starterFiles: WorkspaceFile[];
  files: WorkspaceFile[];
  sqlSchema: SqlSchemaSpec | null;
  hints: string[];
  tests: MaskedTest[];
  passed: boolean;
  testsPassed: number;
  testsTotal: number;
  aiScore: number | null;
  aiEvaluation: AiEvaluationResult | null;
}

export interface ProjectDetail {
  id: string;
  slug: string;
  track: Track;
  title: string;
  subtitle: string;
  description: string;
  difficulty: string;
  isBoss: boolean;
  skillTags: string[];
  estimatedMinutes: number;
  certificate: { publicCode: string; aiAverageScore: number } | null;
  stages: ProjectStageDetail[];
}

export interface ProfileOverview {
  user: User;
  stats: {
    streak: number;
    passedStages: number;
    totalStages: number;
    totalRuns: number;
    certificatesCount: number;
    avgAiScore: number | null;
  };
  skillTree: Array<{
    tag: string;
    tracks: Track[];
    totalStages: number;
    passedStages: number;
    masteryPercent: number;
    avgAiScore: number | null;
  }>;
  activity: Array<{ date: string; runsCount: number; passedCount: number }>;
  certificates: Array<{
    id: string;
    publicCode: string;
    track: Track;
    title: string;
    aiAverageScore: number;
    issuedAt: string;
  }>;
  recentSubmissions: Array<{
    id: string;
    status: 'PASSED' | 'FAILED' | 'ERROR';
    executionMs: number;
    createdAt: string;
    projectTitle: string;
    projectSlug: string;
    track: Track;
    stageTitle: string;
    stageIndex: number;
  }>;
}

export interface PublicCertificate {
  publicCode: string;
  title: string;
  track: Track;
  aiAverageScore: number;
  issuedAt: string;
  completedFilesSnapshot: Array<{
    stageIndex: number;
    stageTitle: string;
    files: WorkspaceFile[];
  }>;
  author: { name: string; handle: string; bio: string };
  project: {
    title: string;
    subtitle: string;
    track: Track;
    skillTags: string[];
    difficulty: string;
  };
}

const TOKEN_KEY = 'codequest_token_v6';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Error HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  async ensureSession(): Promise<User> {
    const existing = getStoredToken();
    if (existing) {
      try {
        const res = await request<{ user: User }>('/api/auth/me');
        return res.user;
      } catch {
        setStoredToken(null);
      }
    }
    const guest = await request<{ token: string; user: User }>('/api/auth/guest', {
      method: 'POST',
    });
    setStoredToken(guest.token);
    return guest.user;
  },

  login(email: string, password: string) {
    return request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  register(email: string, password: string, name: string, handle?: string) {
    return request<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name, handle }),
    });
  },

  getProviders() {
    return request<{ github: boolean; google: boolean; openAiConfigured: boolean }>(
      '/api/auth/providers'
    );
  },

  listProjects() {
    return request<{ projects: ProjectSummary[] }>('/api/projects');
  },

  getProject(slug: string) {
    return request<{ project: ProjectDetail }>(`/api/projects/${slug}`);
  },

  saveDraft(slug: string, stageIndex: number, files: WorkspaceFile[]) {
    return request<{ ok: boolean }>(`/api/projects/${slug}/stages/${stageIndex}/draft`, {
      method: 'PUT',
      body: JSON.stringify({ files }),
    });
  },

  resetStage(slug: string, stageIndex: number) {
    return request<{ files: WorkspaceFile[] }>(`/api/projects/${slug}/stages/${stageIndex}/reset`, {
      method: 'POST',
    });
  },

  runStage(slug: string, stageIndex: number, files: WorkspaceFile[]) {
    return request<{ execution: SandboxExecutionResult }>(
      `/api/projects/${slug}/stages/${stageIndex}/run`,
      {
        method: 'POST',
        body: JSON.stringify({ files }),
      }
    );
  },

  evaluateStage(slug: string, stageIndex: number, files: WorkspaceFile[]) {
    return request<{
      execution: SandboxExecutionResult;
      evaluation: AiEvaluationResult;
      stagePassed: boolean;
      certificate: { publicCode: string; aiAverageScore: number } | null;
    }>(`/api/projects/${slug}/stages/${stageIndex}/evaluate`, {
      method: 'POST',
      body: JSON.stringify({ files }),
    });
  },

  askMentor(
    slug: string,
    stageIndex: number,
    payload: {
      files: WorkspaceFile[];
      question: string;
      history: Array<{ role: 'user' | 'assistant'; content: string }>;
      latestExecution?: SandboxExecutionResult | null;
    }
  ) {
    return request<{
      mentor: {
        mode: 'openai' | 'heuristic-fallback';
        model: string;
        reply: string;
      };
    }>(`/api/projects/${slug}/stages/${stageIndex}/ask`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateProfile(data: { name?: string; bio?: string }) {
    return request<{ user: User }>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  getProfileOverview() {
    return request<ProfileOverview>('/api/profile/overview');
  },

  getPublicCertificate(publicCode: string) {
    return request<{ certificate: PublicCertificate }>(`/api/certificates/${publicCode}`);
  },
};
