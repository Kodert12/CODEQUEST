import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import fastifyStatic from '@fastify/static';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './lib/env.js';
import { authRoutes } from './routes/auth.js';
import { projectRoutes } from './routes/projects.js';
import { profileRoutes } from './routes/profile.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDistDir = path.resolve(__dirname, '../../web/dist');
const legacyAcademiaPath = path.resolve(__dirname, '../../../legacy/CodeQuest.html');

const app = Fastify({
  logger: {
    level: 'info',
  },
});

await app.register(cors, {
  origin: true,
  credentials: true,
});

await app.register(jwt, {
  secret: env.jwtSecret,
});

app.get('/api/health', async () => ({
  ok: true,
  service: 'codequest-api',
  version: '6.0.0',
  openAiConfigured: Boolean(env.openAiApiKey),
}));

app.get('/academia-raw', async (_request, reply) => {
  if (!fs.existsSync(legacyAcademiaPath)) {
    return reply.code(404).send({ error: 'Academia original no encontrada.' });
  }
  return reply
    .type('text/html; charset=utf-8')
    .send(fs.createReadStream(legacyAcademiaPath));
});

await app.register(authRoutes);
await app.register(projectRoutes);
await app.register(profileRoutes);

if (fs.existsSync(webDistDir)) {
  await app.register(fastifyStatic, {
    root: webDistDir,
    prefix: '/',
  });

  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api/')) {
      return reply.code(404).send({ error: 'Endpoint no encontrado' });
    }
    return reply.sendFile('index.html');
  });
}

try {
  await app.listen({ port: env.port, host: env.host });
  console.log(`CodeQuest Studio listening on http://localhost:${env.port}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
