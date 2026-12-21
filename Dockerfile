FROM node:24.24.0-bookworm-slim AS frontend-build
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:24.24.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production FRONTEND_DIST_DIR=/app/public
COPY backend/package*.json ./
RUN npm ci --omit=dev \
    && install -d -m 0700 -o node -g node /var/lib/cove
COPY backend/src/ ./src/
COPY backend/server.js backend/docker-local.js ./
COPY --from=frontend-build /build/frontend/dist/ ./public/
USER node
EXPOSE 5000
CMD ["node", "server.js"]
