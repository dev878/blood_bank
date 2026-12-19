FROM node:20-alpine AS runtime

WORKDIR /app

# Copy manifests and install production dependencies
COPY package.json package-lock.json ./
COPY frontend/package.json ./frontend/

RUN npm ci --omit=dev --ignore-scripts

# Copy modular monolith backend and compatibility shim
COPY backend ./backend
COPY gateway.js ./

ENV NODE_ENV=production
ENV PORT=10000

EXPOSE 10000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:10000/health || exit 1

USER node

CMD ["node", "backend/src/server.js"]
