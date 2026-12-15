import 'dotenv/config';

export const env = {
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || '0.0.0.0',
  jwtSecret: process.env.JWT_SECRET || 'codequest-dev-jwt-secret-change-in-prod',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  openAiApiKey: process.env.OPENAI_API_KEY || '',
  openAiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  sandboxMode: (process.env.SANDBOX_MODE || 'auto') as 'auto' | 'docker' | 'local',
  sandboxTimeoutMs: Number(process.env.SANDBOX_TIMEOUT_MS || 8000),
  githubClientId: process.env.GITHUB_CLIENT_ID || '',
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET || '',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  appUrl: process.env.APP_URL || 'http://localhost:5173',
};
