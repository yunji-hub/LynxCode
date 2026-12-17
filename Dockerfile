# 前端构建阶段
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json ./
# 网页构建无需 Electron 桌面运行包，避免安装时额外下载。
RUN ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm install --no-audit --no-fund --fetch-timeout=30000 --fetch-retries=1 --loglevel=info
COPY . .
RUN npm run build

# 运行阶段：nginx 托管构建产物
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY LICENSE NOTICE TRADEMARKS.md /usr/share/nginx/html/
EXPOSE 80
