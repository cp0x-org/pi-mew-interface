FROM --platform=$BUILDPLATFORM node:14-bullseye AS builder

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends nasm libudev-dev \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_OPTIONS=--max-old-space-size=8192
RUN npm install -g npm@8.8.0

COPY package.json package-lock.json .npmrc ./
COPY scripts/checklockconflicts.sh ./scripts/checklockconflicts.sh
COPY patches ./patches

RUN npm install --no-audit --no-fund

COPY . .

# Ensure local runtime overrides are never baked into the image.
RUN rm -f public/config.json

RUN npm run build:detox-online

FROM nginx:1.27-alpine

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
RUN [ -f /usr/share/nginx/html/config.json ] \
    || cp /usr/share/nginx/html/config.example.json /usr/share/nginx/html/config.json

EXPOSE 80
