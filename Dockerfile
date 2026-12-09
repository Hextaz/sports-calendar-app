# syntax=docker/dockerfile:1
# Deux cibles : `web` (Nuxt/Nitro) et `worker` (synchronisation des sources).
#   docker build --target web -t sports-calendar-web .
#   docker build --target worker -t sports-calendar-worker .

FROM node:26-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
# Corepack n'est plus livré avec Node depuis la v25 : on l'installe (version figée).
RUN npm install -g corepack@0.37.0 && corepack enable
WORKDIR /repo

# ---------- Web ----------
FROM base AS web-build
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
RUN pnpm --filter @sc/web build

FROM node:26-alpine AS web
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=web-build /repo/apps/web/.output ./.output
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", ".output/server/index.mjs"]

# ---------- Worker ----------
FROM base AS worker
ENV NODE_ENV=production
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
  pnpm install --frozen-lockfile --prod --filter "@sc/worker..."
USER node
WORKDIR /repo/apps/worker
CMD ["node", "--import", "tsx", "src/main.ts"]
