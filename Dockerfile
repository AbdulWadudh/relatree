# syntax=docker/dockerfile:1
# Relatree — Bun + HonoX. Build with: docker build -t relatree .
# Coolify: point a "Dockerfile" resource at this file, or use ./docker-compose.yml.

# ---- deps ------------------------------------------------------------------
FROM oven/bun:1.3.1-alpine AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# ---- build -----------------------------------------------------------------
FROM oven/bun:1.3.1-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The build script pins NODE_ENV=production itself, so a stray .env cannot make Vite emit
# dev asset paths (/src/style.css) into a production bundle — a 404 with no build error.
RUN bun run build

# ---- runtime ---------------------------------------------------------------
FROM oven/bun:1.3.1-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

# `dist/index.js` inlines every dependency — verified by booting it with node_modules
# deleted — so the runtime image ships no node_modules and no source.
COPY --from=build --chown=bun:bun /app/dist ./dist

USER bun
EXPOSE 3000

# The app serves its own liveness endpoint; no curl needed in the image.
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD bun -e "const p=Bun.env.PORT??3000;const r=await fetch('http://127.0.0.1:'+p+'/api/health').catch(()=>null);process.exit(r&&r.ok?0:1)"

CMD ["bun", "run", "dist/index.js"]
