FROM node:20-alpine
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY index.js newsletter-route.js ./
COPY webapp ./webapp
COPY public ./public
# Le volume fly.io est monté sur /data/db : la base SQLite y vit (persistante).
ENV MIVRAD_DB=/data/db/mivrad.sqlite
ENV PORT=3000
EXPOSE 3000
CMD ["node", "index.js"]
