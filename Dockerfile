# syntax=docker/dockerfile:1
# Worker Pay Book: one image that serves the API and the app.
#   docker build -t worker-pay-book .
#   docker run --env-file backend/.env -e SETUP_CODE=choose-a-long-code -p 5000:5000 worker-pay-book

ARG NODE_IMAGE=node:22-alpine

# ---- 1. Build the frontend (needs dev tools such as Vite; none of them reach the final image) ----
FROM ${NODE_IMAGE} AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---- 2. Install only the backend's production packages ----
FROM ${NODE_IMAGE} AS backend-deps
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

# ---- 3. Small runtime image ----
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production \
    PORT=5000
WORKDIR /app
# Everything belongs to the built-in unprivileged "node" user (uid 1000), and the app runs as that user.
COPY --from=backend-deps --chown=node:node /app/backend/node_modules ./backend/node_modules
COPY --chown=node:node backend/ ./backend/
COPY --from=frontend --chown=node:node /app/frontend/dist ./frontend/dist
USER 1000:1000
EXPOSE 5000
# Docker marks the container unhealthy if the API stops answering.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 5000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
# Exec form: node receives SIGTERM directly and shuts down cleanly on "docker stop".
CMD ["node", "backend/server.js"]
