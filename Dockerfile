FROM node:24-alpine
ENV NODE_ENV=production TZ=Europe/Berlin
RUN apk add --no-cache tzdata
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY public ./public
# Neutrale Beispiel-Inhalte; im Betrieb wird ./content (deine eigenen) per Volume darübergelegt
COPY content.example ./content
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "server/index.js"]
