# BarrierLens image: one image, two processes.
#   web:    node server.js                          (Next.js standalone server, port 3000)
#   worker: node --import tsx scripts/worker.mjs    (claims audit jobs from Postgres, drives Chromium)
# Configuration is runtime-only (see docs/DEPLOYMENT.md); nothing secret is baked into the image.

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --loglevel=error

FROM deps AS builder
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production
# lib/auth refuses to load in production without a 32+ character secret, and `next build` imports it.
# This placeholder exists only for this RUN; the real secret is supplied when the container starts.
RUN BETTER_AUTH_SECRET=build-only-placeholder-never-used-at-runtime npm run build \
 && npm prune --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

# Production dependencies (the worker runs TypeScript through tsx), then Chromium and its system libraries
# at the exact version the installed Playwright expects.
COPY --from=builder /app/node_modules ./node_modules
RUN npx --no-install playwright install --with-deps chromium \
 && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/lib ./lib
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/package.json ./package.json

# Run unprivileged. The app may create new files under /app; existing files stay read-only.
RUN useradd --create-home --uid 10001 barrierlens && chown barrierlens /app
USER barrierlens

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.js"]
