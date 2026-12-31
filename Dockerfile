FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS build
COPY package.json package-lock.json ./
COPY prisma/schema.prisma ./prisma/
RUN npm ci --no-audit --no-fund
COPY tsconfig.json next.config.mjs ./
COPY src ./src
COPY public ./public
RUN npm run build && npm prune --omit=dev --ignore-scripts --no-audit --no-fund

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
# The deployment checkout uses umask 077. Runtime files must be readable by node.
COPY --chown=node:node package.json next.config.mjs ./
COPY --chown=node:node public ./public
COPY --chown=node:node prisma ./prisma
USER node
RUN node -e "require('./package.json')" && test -r next.config.mjs && test -r prisma/schema.prisma \
    && for migration in prisma/migrations/*/migration.sql; do test -r "$migration" || exit 1; done
EXPOSE 3000
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && exec ./node_modules/.bin/next start -H 0.0.0.0"]
