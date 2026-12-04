# Qaspa Pool - Docker Image
# Uses Node.js 22 LTS with npm and esbuild for bundling

# Build stage
FROM node:22-alpine AS builder

WORKDIR /app

# Install build dependencies (for native modules)
RUN apk add --no-cache python3 make g++

# Copy dependency files
COPY package.json package-lock.json ./

# Install all dependencies (including devDependencies for building)
RUN npm ci

# Copy Prisma schema and generate client
COPY prisma/ ./prisma/
RUN npx prisma generate

# Copy source code
COPY src/ ./src/
COPY tsconfig.json ./

# Build with esbuild (creates dist/index.js bundle)
RUN npm run build

# Production stage
FROM node:22-alpine

WORKDIR /app

# Install runtime dependencies
RUN apk add --no-cache tini wget

# Copy package files for production install
COPY package.json package-lock.json ./

# Install only production dependencies
RUN npm ci --omit=dev

# Copy built application, SQL, and Prisma
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY sql/ ./sql/
COPY docker/entrypoint.sh /entrypoint.sh

# Make entrypoint executable
RUN chmod +x /entrypoint.sh

# Create non-root user
RUN addgroup -g 1001 -S pool && \
    adduser -u 1001 -S pool -G pool

# Create logs directory
RUN mkdir -p logs && chown pool:pool logs

USER pool

# Expose ports
# 3333 - VarDiff Stratum
# 3334 - Static 512
# 3335 - Static 2048
# 9300 - Metrics/Health
EXPOSE 3333 3334 3335 9300

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost:9300/health || exit 1

# Use tini as init with entrypoint script
ENTRYPOINT ["/sbin/tini", "--", "/entrypoint.sh"]
