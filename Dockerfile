FROM alpine:3.25.1@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e AS runtime
RUN apk upgrade --no-cache && apk add --no-cache libstdc++ libatomic
COPY --from=node:24.24.0-alpine3.24@sha256:0a86784c21bbebb1d901d01fcfb06659da580c0d7e81a712d93e4fa2fb3a89f0 /usr/local/bin/node /usr/local/bin/node
WORKDIR /app

FROM runtime AS installer
COPY --from=oven/bun:1.5.0-alpine@sha256:7e147893b5d516a55e86dddb9e2613c9ff255533f43d88ae870f5fc86e897645 /usr/local/bin/bun /usr/local/bin/bun

FROM installer AS build
COPY package*.json ./
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --ignore-scripts --production

FROM runtime
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY . .
CMD ["node", "index.js"]
