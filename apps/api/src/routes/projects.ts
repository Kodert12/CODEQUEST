import type { FastifyInstance } from 'fastify';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { optionalAuth, requireAuth } from './auth.js';
import {
  executeInSandbox,
  type SqlSchemaSpec,
  type UnitTestSpec,
  type WorkspaceFile,
} from '../services/sandbox.js';
import {
  askMentorWithAi,
  evaluateWithAi,
  type MentorLatestExecution,
} from '../services/aiEvaluator.js';

const fileSchema = z.object({
  path: z.string().min(1).max(120),
  content: z.string().max(60_000),
  language: z.string().min(1).max(30),
  readOnly: z.boolean().optional(),
});

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function maskTests(tests: UnitTestSpec[]) {
  return tests.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.visible ? t.description : 'Caso de prueba oculto (edge case / invariante)',
    visible: t.visible,
  }));
}

export async function projectRoutes(app: FastifyInstance) {
  app.get('/api/projects', async (request) => {
    const auth = await optionalAuth(request);
    const projects = await prisma.project.findMany({
      orderBy: [{ track: 'asc' }, { orderIndex: 'asc' }],
      include: {
        stages: {
          orderBy: { stageIndex: 'asc' },
          select: { id: true, stageIndex: true, title: true },
        },
      },
    });

    const progressList = auth
      ? await prisma.userStageProgress.findMany({
          where: { userId: auth.userId },
          select: { projectId: true, stageId: true, passed: true, aiScore: true },
        })
      : [];

    const certs = auth
      ? await prisma.certificate.findMany({
          where: { userId: auth.userId },
          select: { projectId: true, publicCode: true, aiAverageScore: true },
        })
      : [];

    return {
      projects: projects.map((p) => {
        const pProg = progressList.filter((x) => x.projectId === p.id);
        const passedCount = pProg.filter((x) => x.passed).length;
        const cert = certs.find((c) => c.projectId === p.id) || null;
        return {
          id: p.id,
          slug: p.slug,
          track: p.track,
          title: p.title,
          subtitle: p.subtitle,
          description: p.description,
          difficulty: p.difficulty,
          isBoss: p.isBoss,
          skillTags: p.skillTags,
          estimatedMinutes: p.estimatedMinutes,
          orderIndex: p.orderIndex,
          stagesCount: p.stages.length,
          passedStagesCount: passedCount,
          stages: p.stages.map((st) => ({
            ...st,
            passed: pProg.find((x) => x.stageId === st.id)?.passed || false,
            aiScore: pProg.find((x) => x.stageId === st.id)?.aiScore ?? null,
          })),
          certificate: cert,
        };
      }),
    };
  });

  app.get('/api/projects/:slug', async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const auth = await optionalAuth(request);

    const project = await prisma.project.findUnique({
      where: { slug },
      include: {
        stages: { orderBy: { stageIndex: 'asc' } },
      },
    });

    if (!project) {
      return reply.code(404).send({ error: 'Proyecto no encontrado.' });
    }

    const userProgress = auth
      ? await prisma.userStageProgress.findMany({
          where: { userId: auth.userId, projectId: project.id },
        })
      : [];

    const cert = auth
      ? await prisma.certificate.findUnique({
          where: { userId_projectId: { userId: auth.userId, projectId: project.id } },
        })
      : null;

    return {
      project: {
        id: project.id,
        slug: project.slug,
        track: project.track,
        title: project.title,
        subtitle: project.subtitle,
        description: project.description,
        difficulty: project.difficulty,
        isBoss: project.isBoss,
        skillTags: project.skillTags,
        estimatedMinutes: project.estimatedMinutes,
        certificate: cert,
        stages: project.stages.map((st) => {
          const saved = userProgress.find((u) => u.stageId === st.id);
          const tests = st.testSuite as unknown as UnitTestSpec[];
          return {
            id: st.id,
            stageIndex: st.stageIndex,
            title: st.title,
            briefMarkdown: st.briefMarkdown,
            objectives: st.objectives,
            starterFiles: st.starterFiles,
            files: saved?.files || st.starterFiles,
            sqlSchema: st.sqlSchema,
            hints: st.hints,
            tests: maskTests(tests),
            passed: saved?.passed || false,
            testsPassed: saved?.testsPassed || 0,
            testsTotal: tests.length,
            aiScore: saved?.aiScore ?? null,
            aiEvaluation: saved?.aiEvaluation ?? null,
          };
        }),
      },
    };
  });

  app.put('/api/projects/:slug/stages/:stageIndex/draft', async (request, reply) => {
    const auth = await requireAuth(request, reply);
    if (!auth) return;

    const { slug, stageIndex } = request.params as { slug: string; stageIndex: string };
    const bodySchema = z.object({ files: z.array(fileSchema).min(1).max(12) });
    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Archivos inválidos.' });
    }

    const project = await prisma.project.findUnique({
      where: { slug },
      include: { stages: true },
    });
    const stage = project?.stages.find((s) => s.stageIndex === Number(stageIndex));
    if (!project || !stage) {
      return reply.code(404).send({ error: 'Etapa no encontrada.' });
    }

    const tests = stage.testSuite as unknown as UnitTestSpec[];
    await prisma.userStageProgress.upsert({
      where: { userId_stageId: { userId: auth.userId, stageId: stage.id } },
      create: {
        userId: auth.userId,
        projectId: project.id,
        stageId: stage.id,
        files: parsed.data.files,
        testsTotal: tests.length,
      },
      update: {
        files: parsed.data.files,
      },
    });

    return { ok: true };
  });

  app.post('/api/projects/:slug/stages/:stageIndex/reset', async (request, reply) => {
    const auth = await requireAuth(request, reply);
    if (!auth) return;

    const { slug, stageIndex } = request.params as { slug: string; stageIndex: string };
    const project = await prisma.project.findUnique({
      where: { slug },
      include: { stages: true },
    });
    const stage = project?.stages.find((s) => s.stageIndex === Number(stageIndex));
    if (!project || !stage) {
      return reply.code(404).send({ error: 'Etapa no encontrada.' });
    }

    const tests = stage.testSuite as unknown as UnitTestSpec[];
    await prisma.userStageProgress.upsert({
      where: { userId_stageId: { userId: auth.userId, stageId: stage.id } },
      create: {
        userId: auth.userId,
        projectId: project.id,
        stageId: stage.id,
        files: stage.starterFiles as object,
        testsTotal: tests.length,
      },
      update: {
        files: stage.starterFiles as object,
      },
    });

    return { files: stage.starterFiles };
  });

  app.post('/api/projects/:slug/stages/:stageIndex/run', async (request, reply) => {
    const auth = await requireAuth(request, reply);
    if (!auth) return;

    const { slug, stageIndex } = request.params as { slug: string; stageIndex: string };
    const bodySchema = z.object({ files: z.array(fileSchema).min(1).max(12) });
    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Archivos inválidos.' });
    }

    const project = await prisma.project.findUnique({
      where: { slug },
      include: { stages: true },
    });
    const stage = project?.stages.find((s) => s.stageIndex === Number(stageIndex));
    if (!project || !stage) {
      return reply.code(404).send({ error: 'Etapa no encontrada.' });
    }

    const tests = stage.testSuite as unknown as UnitTestSpec[];
    const sqlSchema = (stage.sqlSchema as unknown as SqlSchemaSpec | null) || undefined;
    const files = parsed.data.files as WorkspaceFile[];

    const execution = await executeInSandbox({
      track: project.track,
      files,
      tests,
      sqlSchema,
    });

    const today = todayIso();
    await prisma.activityDay.upsert({
      where: { userId_date: { userId: auth.userId, date: today } },
      create: {
        userId: auth.userId,
        date: today,
        runsCount: 1,
        passedCount: execution.status === 'PASSED' ? 1 : 0,
      },
      update: {
        runsCount: { increment: 1 },
        passedCount: { increment: execution.status === 'PASSED' ? 1 : 0 },
      },
    });

    const existing = await prisma.userStageProgress.findUnique({
      where: { userId_stageId: { userId: auth.userId, stageId: stage.id } },
    });

    const nowPassed = Boolean(existing?.passed) || execution.status === 'PASSED';

    await prisma.userStageProgress.upsert({
      where: { userId_stageId: { userId: auth.userId, stageId: stage.id } },
      create: {
        userId: auth.userId,
        projectId: project.id,
        stageId: stage.id,
        files: files as unknown as object,
        passed: nowPassed,
        testsPassed: execution.testsPassed,
        testsTotal: execution.testsTotal,
        lastRunAt: new Date(),
        completedAt: execution.status === 'PASSED' ? new Date() : null,
      },
      update: {
        files: files as unknown as object,
        passed: nowPassed,
        testsPassed: execution.testsPassed,
        testsTotal: execution.testsTotal,
        lastRunAt: new Date(),
        completedAt:
          existing?.completedAt || (execution.status === 'PASSED' ? new Date() : null),
      },
    });

    await prisma.submission.create({
      data: {
        userId: auth.userId,
        projectId: project.id,
        stageId: stage.id,
        files: files as unknown as object,
        status: execution.status,
        stdout: execution.stdout.slice(0, 10000),
        stderr: execution.stderr.slice(0, 10000),
        testResults: execution.tests as unknown as object,
        executionMs: execution.executionMs,
      },
    });

    // Mask hidden test details in client response
    const safeExecution = {
      ...execution,
      tests: execution.tests.map((t) => ({
        ...t,
        description: t.visible ? t.description : 'Prueba oculta de casos borde',
        expected: t.visible ? t.expected : undefined,
        actual: t.visible ? t.actual : undefined,
        error: t.visible ? t.error : t.passed ? undefined : 'No superó una condición oculta.',
      })),
    };

    return { execution: safeExecution };
  });

  app.post('/api/projects/:slug/stages/:stageIndex/evaluate', async (request, reply) => {
    const auth = await requireAuth(request, reply);
    if (!auth) return;

    const { slug, stageIndex } = request.params as { slug: string; stageIndex: string };
    const bodySchema = z.object({ files: z.array(fileSchema).min(1).max(12) });
    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Archivos inválidos.' });
    }

    const project = await prisma.project.findUnique({
      where: { slug },
      include: { stages: { orderBy: { stageIndex: 'asc' } } },
    });
    const stage = project?.stages.find((s) => s.stageIndex === Number(stageIndex));
    if (!project || !stage) {
      return reply.code(404).send({ error: 'Etapa no encontrada.' });
    }

    const tests = stage.testSuite as unknown as UnitTestSpec[];
    const sqlSchema = (stage.sqlSchema as unknown as SqlSchemaSpec | null) || undefined;
    const files = parsed.data.files as WorkspaceFile[];

    const execution = await executeInSandbox({
      track: project.track,
      files,
      tests,
      sqlSchema,
    });

    const evaluation = await evaluateWithAi({
      track: project.track,
      projectTitle: project.title,
      stageTitle: stage.title,
      stageBrief: stage.briefMarkdown,
      objectives: stage.objectives,
      hints: stage.hints,
      files,
      execution,
    });

    const approvedByAi =
      evaluation.verdict === 'APPROVED' || evaluation.verdict === 'ALTERNATIVE_VALID';
    const stagePassed = execution.status === 'PASSED' || approvedByAi;

    const today = todayIso();
    await prisma.activityDay.upsert({
      where: { userId_date: { userId: auth.userId, date: today } },
      create: {
        userId: auth.userId,
        date: today,
        runsCount: 1,
        passedCount: stagePassed ? 1 : 0,
      },
      update: {
        runsCount: { increment: 1 },
        passedCount: { increment: stagePassed ? 1 : 0 },
      },
    });

    const existing = await prisma.userStageProgress.findUnique({
      where: { userId_stageId: { userId: auth.userId, stageId: stage.id } },
    });

    await prisma.userStageProgress.upsert({
      where: { userId_stageId: { userId: auth.userId, stageId: stage.id } },
      create: {
        userId: auth.userId,
        projectId: project.id,
        stageId: stage.id,
        files: files as unknown as object,
        passed: stagePassed,
        testsPassed: execution.testsPassed,
        testsTotal: execution.testsTotal,
        aiScore: evaluation.score,
        aiEvaluation: evaluation as unknown as object,
        lastRunAt: new Date(),
        completedAt: stagePassed ? new Date() : null,
      },
      update: {
        files: files as unknown as object,
        passed: Boolean(existing?.passed) || stagePassed,
        testsPassed: execution.testsPassed,
        testsTotal: execution.testsTotal,
        aiScore: evaluation.score,
        aiEvaluation: evaluation as unknown as object,
        lastRunAt: new Date(),
        completedAt: existing?.completedAt || (stagePassed ? new Date() : null),
      },
    });

    await prisma.submission.create({
      data: {
        userId: auth.userId,
        projectId: project.id,
        stageId: stage.id,
        files: files as unknown as object,
        status: stagePassed ? 'PASSED' : execution.status,
        stdout: execution.stdout.slice(0, 10000),
        stderr: execution.stderr.slice(0, 10000),
        testResults: execution.tests as unknown as object,
        aiEvaluation: evaluation as unknown as object,
        executionMs: execution.executionMs,
      },
    });

    // Check if all stages of project are now completed -> issue verifiable certificate
    let certificate = null;
    const allProgress = await prisma.userStageProgress.findMany({
      where: { userId: auth.userId, projectId: project.id },
    });

    const allStagesPassed =
      project.stages.length > 0 &&
      project.stages.every((st) => allProgress.some((p) => p.stageId === st.id && p.passed));

    if (allStagesPassed) {
      const scores = allProgress.map((p) => p.aiScore).filter((s): s is number => typeof s === 'number');
      const avgScore = scores.length
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : evaluation.score;

      const snapshot = project.stages.map((st) => ({
        stageIndex: st.stageIndex,
        stageTitle: st.title,
        files: allProgress.find((p) => p.stageId === st.id)?.files || st.starterFiles,
      }));

      const publicCode = `CQ-${project.track}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      certificate = await prisma.certificate.upsert({
        where: { userId_projectId: { userId: auth.userId, projectId: project.id } },
        create: {
          publicCode,
          userId: auth.userId,
          projectId: project.id,
          track: project.track,
          title: project.title,
          aiAverageScore: avgScore,
          completedFilesSnapshot: snapshot as unknown as object,
        },
        update: {
          aiAverageScore: avgScore,
          completedFilesSnapshot: snapshot as unknown as object,
        },
      });
    }

    const safeExecution = {
      ...execution,
      tests: execution.tests.map((t) => ({
        ...t,
        description: t.visible ? t.description : 'Prueba oculta de casos borde',
        expected: t.visible ? t.expected : undefined,
        actual: t.visible ? t.actual : undefined,
        error: t.visible ? t.error : t.passed ? undefined : 'No superó una condición oculta.',
      })),
    };

    return {
      execution: safeExecution,
      evaluation,
      stagePassed,
      certificate,
    };
  });

  app.post('/api/projects/:slug/stages/:stageIndex/ask', async (request, reply) => {
    const auth = await requireAuth(request, reply);
    if (!auth) return;

    const { slug, stageIndex } = request.params as { slug: string; stageIndex: string };
    const bodySchema = z.object({
      files: z.array(fileSchema).min(1).max(12),
      question: z.string().trim().min(1, 'La pregunta es obligatoria.').max(1200, 'La pregunta excede 1200 caracteres.'),
      history: z
        .array(
          z.object({
            role: z.enum(['user', 'assistant']),
            content: z.string().min(1).max(4000),
          })
        )
        .max(20)
        .optional(),
      latestExecution: z.any().optional(),
    });

    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const project = await prisma.project.findUnique({
      where: { slug },
      include: { stages: true },
    });
    const stage = project?.stages.find((s) => s.stageIndex === Number(stageIndex));
    if (!project || !stage) {
      return reply.code(404).send({ error: 'Etapa no encontrada.' });
    }

    const latestExecution =
      parsed.data.latestExecution && typeof parsed.data.latestExecution === 'object'
        ? (parsed.data.latestExecution as MentorLatestExecution)
        : undefined;

    const result = await askMentorWithAi({
      track: project.track,
      projectTitle: project.title,
      stageTitle: stage.title,
      stageBrief: stage.briefMarkdown,
      objectives: stage.objectives,
      hints: stage.hints,
      files: parsed.data.files as WorkspaceFile[],
      question: parsed.data.question,
      history: parsed.data.history ?? [],
      latestExecution,
    });

    return { mentor: result };
  });
}

