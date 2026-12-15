import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { env } from './lib/env.js';
import { authRoutes } from './routes/auth.js';
import { projectRoutes } from './routes/projects.js';
import { profileRoutes } from './routes/profile.js';

async function testApi() {
  const app = Fastify();
  await app.register(cors, { origin: true });
  await app.register(jwt, { secret: env.jwtSecret });
  await app.register(authRoutes);
  await app.register(projectRoutes);
  await app.register(profileRoutes);
  await app.ready();

  // 1. Guest auth
  const guestRes = await app.inject({ method: 'POST', url: '/api/auth/guest' });
  if (guestRes.statusCode !== 200) throw new Error('guest failed: ' + guestRes.statusCode);
  const { token } = guestRes.json();
  const headers = { authorization: `Bearer ${token}` };

  // 2. List projects
  const listRes = await app.inject({ method: 'GET', url: '/api/projects', headers });
  if (listRes.statusCode !== 200) throw new Error('list failed: ' + listRes.statusCode);
  console.log('Projects:', listRes.json().projects.length);

  // 3. Get project detail
  const projRes = await app.inject({ method: 'GET', url: '/api/projects/sql-retail-analytics', headers });
  if (projRes.statusCode !== 200) throw new Error('proj detail failed: ' + projRes.statusCode);

  // 4. Run stage 1 with valid solution
  const runRes = await app.inject({
    method: 'POST',
    url: '/api/projects/sql-retail-analytics/stages/1/run',
    headers,
    payload: {
      files: [
        {
          path: '01_category_revenue.sql',
          language: 'sql',
          content: `SELECT p.category, SUM(oi.quantity) AS units_sold, SUM(oi.quantity * p.unit_price) AS revenue FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id WHERE o.status = 'PAID' GROUP BY p.category ORDER BY revenue DESC;`,
        },
      ],
    },
  });
  if (runRes.statusCode !== 200) throw new Error('run failed: ' + runRes.statusCode + ' ' + runRes.body);
  console.log('SQL Run status:', runRes.json().execution.status, runRes.json().execution.testsPassed + '/' + runRes.json().execution.testsTotal);

  // 5. Evaluate stage 1 on boss project to test full certificate issuance
  const evalBoss = await app.inject({
    method: 'POST',
    url: '/api/projects/sql-boss-audit/stages/1/evaluate',
    headers,
    payload: {
      files: [
        {
          path: 'audit_fix.sql',
          language: 'sql',
          content: `SELECT c.id AS customer_id, c.name, COUNT(DISTINCT o.id) AS paid_orders_count, COALESCE(SUM(oi.quantity * p.unit_price), 0) AS net_revenue FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID' LEFT JOIN order_items oi ON oi.order_id = o.id LEFT JOIN products p ON p.id = oi.product_id GROUP BY c.id, c.name ORDER BY c.id ASC;`,
        },
      ],
    },
  });
  if (evalBoss.statusCode !== 200) throw new Error('eval failed: ' + evalBoss.statusCode);
  const certCode = evalBoss.json().certificate?.publicCode;
  if (!certCode) throw new Error('Certificate was not issued on boss project completion!');
  console.log('Issued Certificate:', certCode, 'AI Score:', evalBoss.json().evaluation.score);

  // 6. Profile overview
  const profRes = await app.inject({ method: 'GET', url: '/api/profile/overview', headers });
  if (profRes.statusCode !== 200) throw new Error('profile failed: ' + profRes.statusCode + ' ' + profRes.body);
  console.log('Profile Stats:', profRes.json().stats);

  // 7. Public certificate
  const certRes = await app.inject({ method: 'GET', url: `/api/certificates/${certCode}` });
  if (certRes.statusCode !== 200) throw new Error('cert failed: ' + certRes.statusCode);
  console.log('Public Cert verified for:', certRes.json().certificate.author.handle);

  await app.close();
}

testApi().catch((e) => {
  console.error(e);
  process.exit(1);
});
