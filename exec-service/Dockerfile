FROM node:20-alpine
WORKDIR /app
RUN npm install --no-audit --no-fund @babel/parser@7.28.5
COPY server.mjs editor-plugin.mjs editor-runtime.js source-patches.mjs preview-leases.mjs ./
EXPOSE 3001
CMD ["node", "server.mjs"]
