# Примерен Dockerfile за Cloud Run / собствен сървър.
# ВАЖНО: SQLite изисква постоянен диск. При Cloud Run монтирайте volume
# в /app/data (--add-volume) или заменете базата с PostgreSQL.
FROM node:22-slim

WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

RUN mkdir -p /app/data
VOLUME ["/app/data"]

EXPOSE 3000
CMD ["node", "server.js"]
