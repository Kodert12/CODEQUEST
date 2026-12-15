FROM node:22-bookworm-slim

# Install runtime dependencies for Prisma + multi-language sandbox (Python 3 + Java JDK)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    openssl \
    python3 \
    default-jdk-headless \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy workspace manifests first for layer caching
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY apps/api/prisma ./apps/api/prisma

RUN npm ci

# Copy application source and original self-contained Academia
COPY apps ./apps
COPY legacy/CodeQuest.html ./legacy/CodeQuest.html

# Generate Prisma client and build both API and Web
RUN npx --workspace=apps/api prisma generate && npm run build

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4000
ENV SANDBOX_MODE=local

EXPOSE 4000

# Sync schema, upsert seed projects safely, and start Fastify (serves API + apps/web/dist)
CMD ["sh", "-c", "npx --workspace=apps/api prisma db push --skip-generate && node apps/api/dist/seed.js && node apps/api/dist/index.js"]
