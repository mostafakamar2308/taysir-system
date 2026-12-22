# syntax=docker/dockerfile:1

# ---------- deps: full install (build tooling + Prisma CLI for migrations) ----------
FROM node:22-alpine AS deps
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# ---------- builder: build Next.js + WSS/worker bundles ----------
FROM node:22-alpine AS builder
RUN corepack enable
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_WS_URL
ARG NEXT_PUBLIC_MIXPANEL_TOKEN
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_WS_URL=$NEXT_PUBLIC_WS_URL \
    NEXT_PUBLIC_MIXPANEL_TOKEN=$NEXT_PUBLIC_MIXPANEL_TOKEN \
    NEXT_PUBLIC_VAPID_PUBLIC_KEY=$NEXT_PUBLIC_VAPID_PUBLIC_KEY \
    NODE_ENV=production

RUN DATABASE_URL=postgres://academy_user:placeholder@postgres:5432/academy_app \
    pnpm prisma generate
RUN DATABASE_URL=postgres://academy_user:placeholder@postgres:5432/academy_app \
    ENCRYPTION_KEY=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY= \
    pnpm build

# ---------- runner: runtime artifacts only ----------
FROM node:22-alpine AS runner
RUN corepack enable && apk add --no-cache tini
WORKDIR /app
ENV NODE_ENV=production

COPY package.json next.config.ts prisma.config.ts tsconfig.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/generated ./generated
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/public ./public

EXPOSE 3000 3001

ENTRYPOINT ["/sbin/tini", "--"]
