FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.6.5 --activate
WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/database/package.json ./packages/database/
COPY services/api/package.json ./services/api/

RUN pnpm install --filter @echo/api...

COPY packages/shared ./packages/shared
COPY packages/database ./packages/database
COPY services/api ./services/api

RUN pnpm --filter @echo/database db:generate
RUN pnpm --filter @echo/shared build && pnpm --filter @echo/database build && pnpm --filter @echo/api build

EXPOSE 4000
CMD ["node", "services/api/dist/index.js"]
