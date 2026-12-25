FROM node:26-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818 AS build
WORKDIR /app

ARG NEXT_PUBLIC_BASE_PATH=""
ENV NEXT_PUBLIC_BASE_PATH=$NEXT_PUBLIC_BASE_PATH

# Build-time feature flags (see src/lib/utils/features.ts). Vite inlines VITE_*
# during `npm run build`, so they must be declared here to survive the compose
# build-arg hop; without them the flags silently stay OFF in the image.
ARG VITE_FEATURE_DOOR_CHECKIN="false"
ARG VITE_FEATURE_CERTIFICATES="false"
ENV VITE_FEATURE_DOOR_CHECKIN=$VITE_FEATURE_DOOR_CHECKIN
ENV VITE_FEATURE_CERTIFICATES=$VITE_FEATURE_CERTIFICATES

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Static bundle served by nginx, with /api proxied to the backend so the app
# stays on a single origin (the /api proxy convention).
FROM nginx:alpine@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8
COPY --from=build /app/dist /usr/share/nginx/html
RUN printf 'server {\n\
    listen 3000;\n\
    client_max_body_size 2M;\n\
    root /usr/share/nginx/html;\n\
    index index.html;\n\
    add_header X-Frame-Options "SAMEORIGIN" always;\n\
    add_header X-Content-Type-Options "nosniff" always;\n\
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;\n\
    add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;\n\
    add_header Cross-Origin-Opener-Policy "same-origin" always;\n\
    add_header Cross-Origin-Resource-Policy "same-origin" always;\n\
    add_header Content-Security-Policy "default-src \x27self\x27; script-src \x27self\x27 https://accounts.google.com https://static.cloudflareinsights.com https://challenges.cloudflare.com; script-src-attr \x27none\x27; style-src \x27self\x27 \x27unsafe-inline\x27; font-src \x27self\x27 data:; img-src \x27self\x27 data: blob: https:; connect-src \x27self\x27 https://labtnl.site https://accounts.google.com https://cloudflareinsights.com https://challenges.cloudflare.com; frame-src \x27self\x27 https://www.google.com https://maps.google.com https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://challenges.cloudflare.com; worker-src \x27self\x27; manifest-src \x27self\x27; form-action \x27self\x27; object-src \x27none\x27; base-uri \x27self\x27; frame-ancestors \x27self\x27;" always;\n\
    location ~ (^|/)\.(?!well-known(?:/|$)) { return 404; }\n\
    location ~ ^/api/(?:admin/media|admin/lab-photos/) { client_max_body_size 11M; proxy_pass http://backend:8001; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }\n\
    location ^~ /api/registrations/ { client_max_body_size 21M; proxy_pass http://backend:8001; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }\n\
    location ^~ /api/media-files/ { proxy_pass http://backend:8001; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }\n\
    location /api/ { proxy_pass http://backend:8001; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }\n\
    location / { try_files $uri $uri/ /index.html; }\n\
    }\n' > /etc/nginx/conf.d/default.conf \
    && sed -i 's|^pid .*|pid /tmp/nginx.pid;|; /^user /d' /etc/nginx/nginx.conf \
    && chown -R nginx:nginx /var/cache/nginx /var/log/nginx /etc/nginx/conf.d /usr/share/nginx/html
USER nginx
EXPOSE 3000
