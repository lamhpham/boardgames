FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
COPY engine/package.json engine/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --omit=dev && npm cache clean --force
COPY . .
RUN npm run build
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["node", "--import", "tsx", "server/src/index.ts"]
