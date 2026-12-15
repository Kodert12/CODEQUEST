import type { FastifyInstance } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from './auth.js';

export async function profileRoutes(app: FastifyInstance) {
  app.get('/api/profile/overview', async (request, reply) => {
    const auth = await requireAuth(request, reply);
    if (!auth) return;

    const [user, projects, progress, activity, certificates, recentSubmissions] = await Promise.all([
      prisma.user.findUnique({ where: { id: auth.userId } }),
      prisma.project.findMany({
        include: { stages: { select: { id: true } } },
      }),
      prisma.userStageProgress.findMany({
        where: { userId: auth.userId },
      }),
      prisma.activityDay.findMany({
        where: { userId: auth.userId },
        orderBy: { date: 'asc' },
      }),
      prisma.certificate.findMany({
        where: { userId: auth.userId },
        orderBy: { issuedAt: 'desc' },
      }),
      prisma.submission.findMany({
        where: { userId: auth.userId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          project: { select: { title: true, slug: true, track: true } },
          stage: { select: { title: true, stageIndex: true } },
        },
      }),
    ]);

    if (!user) return reply.code(404).send({ error: 'Usuario no encontrado' });

    // Compute Skill Tree mastery from project skillTags
    const skillMap = new Map<
      string,
      { tag: string; tracks: Set<string>; totalStages: number; passedStages: number; scores: number[] }
    >();

    for (const p of projects) {
      for (const tag of p.skillTags) {
        const entry = skillMap.get(tag) ?? {
          tag,
          tracks: new Set<string>(),
          totalStages: 0,
          passedStages: 0,
          scores: [],
        };
        entry.tracks.add(p.track);
        entry.totalStages += p.stages.length;
        const pProg = progress.filter((x) => x.projectId === p.id);
        entry.passedStages += pProg.filter((x) => x.passed).length;
        for (const x of pProg) {
          if (typeof x.aiScore === 'number') entry.scores.push(x.aiScore);
        }
        skillMap.set(tag, entry);
      }
    }

    const skillTree = Array.from(skillMap.values()).map((s) => ({
      tag: s.tag,
      tracks: Array.from(s.tracks),
      totalStages: s.totalStages,
      passedStages: s.passedStages,
      masteryPercent: s.totalStages ? Math.round((100 * s.passedStages) / s.totalStages) : 0,
      avgAiScore: s.scores.length
        ? Math.round(s.scores.reduce((a, b) => a + b, 0) / s.scores.length)
        : null,
    }));

    // Compute streak
    const activeDates = new Set(activity.filter((a) => a.runsCount > 0).map((a) => a.date));
    let streak = 0;
    const cursor = new Date();
    for (let i = 0; i < 365; i++) {
      const iso = cursor.toISOString().slice(0, 10);
      if (activeDates.has(iso)) {
        streak++;
        cursor.setUTCDate(cursor.getUTCDate() - 1);
      } else if (i === 0) {
        // allow today to not have activity yet if yesterday had it
        cursor.setUTCDate(cursor.getUTCDate() - 1);
      } else {
        break;
      }
    }

    const aiScores = progress.map((p) => p.aiScore).filter((s): s is number => typeof s === 'number');
    const avgAiScore = aiScores.length
      ? Math.round(aiScores.reduce((a, b) => a + b, 0) / aiScores.length)
      : null;

    return {
      user: {
        id: user.id,
        name: user.name,
        handle: user.handle,
        email: user.email,
        isGuest: user.isGuest,
        bio: user.bio,
      },
      stats: {
        streak,
        passedStages: progress.filter((p) => p.passed).length,
        totalStages: projects.reduce((sum, p) => sum + p.stages.length, 0),
        totalRuns: activity.reduce((sum, a) => sum + a.runsCount, 0),
        certificatesCount: certificates.length,
        avgAiScore,
      },
      skillTree,
      activity,
      certificates,
      recentSubmissions: recentSubmissions.map((s) => ({
        id: s.id,
        status: s.status,
        executionMs: s.executionMs,
        createdAt: s.createdAt,
        projectTitle: s.project.title,
        projectSlug: s.project.slug,
        track: s.project.track,
        stageTitle: s.stage.title,
        stageIndex: s.stage.stageIndex,
      })),
    };
  });

  app.get('/api/certificates/:publicCode', async (request, reply) => {
    const { publicCode } = request.params as { publicCode: string };

    const cert = await prisma.certificate.findUnique({
      where: { publicCode },
      include: {
        user: { select: { name: true, handle: true, bio: true } },
        project: { select: { title: true, subtitle: true, track: true, skillTags: true, difficulty: true } },
      },
    });

    if (!cert) {
      return reply.code(404).send({ error: 'Certificado no encontrado.' });
    }

    return {
      certificate: {
        publicCode: cert.publicCode,
        title: cert.title,
        track: cert.track,
        aiAverageScore: cert.aiAverageScore,
        issuedAt: cert.issuedAt,
        completedFilesSnapshot: cert.completedFilesSnapshot,
        author: cert.user,
        project: cert.project,
      },
    };
  });
}
