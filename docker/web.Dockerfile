# syntax=docker/dockerfile:1

FROM node:22-alpine AS deps
WORKDIR /repo/apps/web

COPY apps/web/package.json apps/web/package-lock.json ./
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /repo/apps/web

COPY --from=deps /repo/apps/web/node_modules ./node_modules
COPY apps/web/ ./
COPY evidence/pilot-formula/artifacts/synthetic_stem_demo.pptx ./samples/synthetic_stem_demo.pptx
COPY evidence/pilot-formula/artifacts/synthetic_stem_demo.pdf ./samples/synthetic_stem_demo.pdf

# Ensure offline stage defaults baked into client build (no Supabase URL leaked/inlined)
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_ENABLE_DEMO_SWITCHER=true \
    NEXT_PUBLIC_DEMO_FALLBACK_MODE=true \
    NEXT_PUBLIC_SUPABASE_URL="" \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=""

RUN rm -f .env .env.* && rm -rf .data && npm run build

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs && \
    mkdir -p /app/.data && \
    chown -R nextjs:nodejs /app

COPY --from=builder --chown=nextjs:nodejs /repo/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /repo/apps/web/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /repo/apps/web/public ./public
COPY --from=builder --chown=nextjs:nodejs /repo/apps/web/samples ./samples

USER nextjs

EXPOSE 3000

CMD ["node", "server.js"]
