# Multi-stage production Dockerfile for @toss-sim/backend + built React frontend
FROM node:22-alpine AS builder

WORKDIR /app

# Copy workspace manifests first for optimal Docker layer caching
COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

# Install all workspace dependencies (shared + backend + frontend)
RUN npm ci

# Copy source files and build shared -> backend -> frontend
COPY packages/shared ./packages/shared
COPY backend ./backend
COPY frontend ./frontend

RUN npm --workspace=@toss-sim/shared run build \
 && npm --workspace=@toss-sim/backend run build \
 && npm --workspace=@toss-sim/frontend run build

# Prune devDependencies for lean runtime image (backend runtime only)
RUN npm prune --omit=dev --workspace=@toss-sim/shared --workspace=@toss-sim/backend

# --- Production Runtime ---
FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8000

COPY --from=builder --chown=node:node /app/package.json ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages/shared/package.json ./packages/shared/
COPY --from=builder --chown=node:node /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder --chown=node:node /app/backend/package.json ./backend/
COPY --from=builder --chown=node:node /app/backend/dist ./backend/dist
COPY --from=builder --chown=node:node /app/frontend/dist ./frontend/dist

USER node
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8000/api/health || exit 1

CMD ["node", "backend/dist/index.js"]
