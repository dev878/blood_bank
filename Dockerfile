FROM node:20-alpine AS runtime

WORKDIR /app

# Install root & backend workspace dependencies cleanly
COPY package.json package-lock.json ./
COPY services/donor-service/package.json ./services/donor-service/
COPY services/inventory-service/package.json ./services/inventory-service/
COPY services/request-service/package.json ./services/request-service/
COPY services/notification-service/package.json ./services/notification-service/
COPY frontend/package.json ./frontend/

RUN npm ci --omit=dev --ignore-scripts

COPY gateway.js migrate.js ./
COPY shared ./shared
COPY services ./services

ENV NODE_ENV=production
ENV PORT=10000

EXPOSE 10000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:10000/health || exit 1

USER node

CMD ["node", "gateway.js"]
