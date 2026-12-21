FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY server/livekit-server.js server/livekit-app.js server/camera-access.js server/fcm-alerter.js ./server/
COPY server/viewer ./server/viewer
USER node
EXPOSE 5001
CMD ["node", "server/livekit-server.js"]
