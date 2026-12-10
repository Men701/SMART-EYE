# --- build ---
FROM node:20-alpine AS build
WORKDIR /app
ARG VITE_DEMO_AUTH=true
ENV VITE_DEMO_AUTH=$VITE_DEMO_AUTH
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm install --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# --- serve ---
FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=build /app/dist/landing/index.html /usr/share/nginx/html/index.html
COPY nginx/security_headers.conf /etc/nginx/security_headers.conf
COPY infra/nginx/default.conf /etc/nginx/conf.d/default.conf
RUN nginx -t
EXPOSE 80
