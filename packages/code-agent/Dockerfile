# syntax=docker/dockerfile:1.4
# Code agent: MCP server giving @Chat read access to a clone of the repo
FROM oven/bun:alpine

# git clones and reads the repo; ripgrep backs grep_code
RUN apk add --no-cache git ripgrep

WORKDIR /app

COPY package.json bun.lock ./
COPY packages/code-agent/package.json ./packages/code-agent/

RUN --mount=type=cache,target=/root/.bun/install/cache bun install --ignore-scripts --filter @ai-chat/code-agent

COPY packages/code-agent ./packages/code-agent

ENV NODE_ENV=production
ENV CODE_AGENT_WORKSPACE_DIR=/workspace

EXPOSE 3010

HEALTHCHECK --interval=30s --timeout=3s --start-period=60s --retries=3 \
  CMD bun -e "fetch('http://localhost:3010/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))" || exit 1

CMD ["bun", "packages/code-agent/src/main.ts"]
