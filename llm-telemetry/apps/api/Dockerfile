# Build from monorepo root context (docker-compose sets context: .)
FROM node:20-alpine AS base
WORKDIR /app

# ---- deps stage: install all workspace deps ----
FROM base AS deps
# Copy root manifest + workspace manifests
COPY package.json package-lock.json* ./
COPY packages/sdk/package.json ./packages/sdk/package.json
COPY apps/api/package.json ./apps/api/package.json
# Install everything (workspaces)
RUN npm install --legacy-peer-deps

# ---- sdk build ----
FROM deps AS sdk-builder
COPY packages/sdk ./packages/sdk
RUN npm run build --workspace=packages/sdk

# ---- api build ----
FROM sdk-builder AS api-builder
COPY apps/api ./apps/api
RUN npm run build --workspace=apps/api

# ---- production runner ----
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Copy built artifacts
COPY --from=api-builder /app/apps/api/dist ./dist
COPY --from=api-builder /app/apps/api/package.json ./package.json
COPY --from=api-builder /app/node_modules ./node_modules
# Copy migrations so they're available at runtime
COPY --from=api-builder /app/apps/api/src/db/migrations ./dist/db/migrations

EXPOSE 3001
CMD ["node", "dist/index.js"]
