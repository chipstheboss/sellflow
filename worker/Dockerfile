FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma/schema.prisma ./prisma/schema.prisma
RUN npm ci
RUN npm prune --omit=dev --ignore-scripts

ENV NODE_ENV=production
COPY --chown=node:node tsconfig.json ./
COPY --chown=node:node lib ./lib
COPY --chown=node:node repositories ./repositories
COPY --chown=node:node services ./services
COPY --chown=node:node worker ./worker
USER node
CMD ["node", "--import", "tsx", "worker/index.ts"]
