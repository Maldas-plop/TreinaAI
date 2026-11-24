
FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:26-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY scripts ./scripts
COPY migrations ./migrations
COPY migrations-vector ./migrations-vector
COPY seeds ./seeds
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
