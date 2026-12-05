FROM node:22-alpine AS build
WORKDIR /app
COPY client/package*.json ./client/
RUN npm ci --prefix client
COPY client ./client
RUN rm -f client/.env && npm run build --prefix client
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3001 DATA_DIR=/data
COPY server/package*.json ./server/
RUN npm ci --omit=dev --prefix server && mkdir /data && chown node:node /data
COPY server/src ./server/src
COPY --from=build /app/client/dist ./client/dist
USER node
EXPOSE 3001
CMD ["node", "server/src/app.js"]
