# The API (apps/api). Build from the repository root: docker build -t mockflow-api .
FROM node:24-alpine AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY scripts ./scripts
COPY apps/api/package.json apps/api/
COPY apps/dashboard/package.json apps/dashboard/

FROM manifests AS build
RUN npm ci --workspace @mockflow/api --include-workspace-root --no-audit --no-fund
COPY apps/api apps/api
RUN npm run build --workspace @mockflow/api

FROM manifests
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3333
RUN npm ci --omit=dev --workspace @mockflow/api --ignore-scripts --no-audit --no-fund \
  && npm cache clean --force
COPY --from=build --chown=node:node /app/apps/api/build apps/api/build
WORKDIR /app/apps/api/build
USER node
EXPOSE 3333
# Migrations first: a lock in the database keeps two starting servers apart.
CMD ["sh", "-c", "node ace.js migration:run --force && exec node bin/server.js"]
