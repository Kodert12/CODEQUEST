import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { env } from '../lib/env.js';

export interface JwtPayload {
  userId: string;
  isGuest: boolean;
}

export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<JwtPayload | null> {
  try {
    await request.jwtVerify();
    return request.user as JwtPayload;
  } catch {
    reply.code(401).send({ error: 'No autorizado. Inicia sesión o usa el modo invitado.' });
    return null;
  }
}

export async function optionalAuth(request: FastifyRequest): Promise<JwtPayload | null> {
  try {
    if (!request.headers.authorization) return null;
    await request.jwtVerify();
    return request.user as JwtPayload;
  } catch {
    return null;
  }
}

function sanitizeUser(u: {
  id: string;
  email: string | null;
  name: string;
  handle: string;
  isGuest: boolean;
  bio: string;
  createdAt: Date;
}) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    handle: u.handle,
    isGuest: u.isGuest,
    bio: u.bio,
    createdAt: u.createdAt,
  };
}

export async function authRoutes(app: FastifyInstance) {
  app.get('/api/auth/providers', async () => {
    return {
      github: Boolean(env.githubClientId && env.githubClientSecret),
      google: Boolean(env.googleClientId && env.googleClientSecret),
      openAiConfigured: Boolean(env.openAiApiKey),
    };
  });

  app.post('/api/auth/guest', async () => {
    const suffix = crypto.randomBytes(4).toString('hex');
    const user = await prisma.user.create({
      data: {
        name: `Invitado ${suffix.slice(0, 4).toUpperCase()}`,
        handle: `guest_${suffix}`,
        isGuest: true,
      },
    });
    const token = app.jwt.sign({ userId: user.id, isGuest: true });
    return { token, user: sanitizeUser(user) };
  });

  app.post('/api/auth/register', async (request, reply) => {
    const bodySchema = z.object({
      email: z.string().email('Correo inválido'),
      password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
      name: z.string().trim().min(2, 'Nombre muy corto').max(50),
      handle: z
        .string()
        .trim()
        .regex(/^[a-zA-Z0-9_-]{3,24}$/, 'Handle inválido (3-24 caracteres alfanuméricos)')
        .optional(),
    });

    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message || 'Datos inválidos' });
    }

    const { email, password, name } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const existingEmail = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingEmail) {
      return reply.code(409).send({ error: 'Ese correo ya está registrado.' });
    }

    const baseHandle = (
      parsed.data.handle ||
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 16) ||
      'dev'
    ).toLowerCase();

    let candidateHandle = baseHandle;
    const takenHandle = await prisma.user.findUnique({ where: { handle: candidateHandle } });
    if (takenHandle) {
      candidateHandle = `${baseHandle}_${crypto.randomBytes(2).toString('hex')}`;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const guestPayload = await optionalAuth(request);

    let user;
    if (guestPayload?.isGuest) {
      const guestUser = await prisma.user.findUnique({ where: { id: guestPayload.userId } });
      if (guestUser && guestUser.isGuest) {
        user = await prisma.user.update({
          where: { id: guestUser.id },
          data: {
            email: normalizedEmail,
            passwordHash,
            name,
            handle: candidateHandle,
            isGuest: false,
          },
        });
      }
    }

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          name,
          handle: candidateHandle,
          isGuest: false,
        },
      });
    }

    const token = app.jwt.sign({ userId: user.id, isGuest: false });
    return { token, user: sanitizeUser(user) };
  });

  app.post('/api/auth/login', async (request, reply) => {
    const bodySchema = z.object({
      email: z.string().email(),
      password: z.string().min(1),
    });

    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Credenciales inválidas.' });
    }

    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email.toLowerCase() },
    });

    if (!user || !user.passwordHash) {
      return reply.code(401).send({ error: 'Correo o contraseña incorrectos.' });
    }

    const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!ok) {
      return reply.code(401).send({ error: 'Correo o contraseña incorrectos.' });
    }

    const token = app.jwt.sign({ userId: user.id, isGuest: false });
    return { token, user: sanitizeUser(user) };
  });

  app.get('/api/auth/me', async (request, reply) => {
    const auth = await requireAuth(request, reply);
    if (!auth) return;

    const user = await prisma.user.findUnique({ where: { id: auth.userId } });
    if (!user) return reply.code(404).send({ error: 'Usuario no encontrado' });

    return { user: sanitizeUser(user) };
  });

  app.patch('/api/auth/me', async (request, reply) => {
    const auth = await requireAuth(request, reply);
    if (!auth) return;

    const bodySchema = z.object({
      name: z.string().trim().min(2, 'Nombre muy corto').max(50, 'Nombre demasiado largo').optional(),
      bio: z.string().trim().max(200, 'La biografía no puede superar 200 caracteres').optional(),
    });

    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const existing = await prisma.user.findUnique({ where: { id: auth.userId } });
    if (!existing) {
      return reply.code(404).send({ error: 'Usuario no encontrado' });
    }

    const data: { name?: string; bio?: string } = {};
    if (parsed.data.name !== undefined) data.name = parsed.data.name;
    if (parsed.data.bio !== undefined) data.bio = parsed.data.bio;

    if (Object.keys(data).length === 0) {
      return reply.code(400).send({ error: 'Debes enviar al menos un campo (name o bio) para actualizar.' });
    }

    const updated = await prisma.user.update({
      where: { id: auth.userId },
      data,
    });

    return { user: sanitizeUser(updated) };
  });
}

