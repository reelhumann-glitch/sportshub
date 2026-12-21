FROM node:24-bookworm-slim
LABEL org.opencontainers.image.source="https://github.com/reelhumann-glitch/sportshub"
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force && mkdir /app/data && chown node:node /app/data
COPY src/*.js ./src/
COPY docs/catalogs.js docs/team-index.js docs/languages.js docs/favourites.js docs/favourites.css ./docs/
COPY hosted/public/setup.css ./hosted/public/
COPY assets/AtkinsonHyperlegibleNext.ttf ./assets/
COPY hosted/public/themes/ ./hosted/public/themes/
COPY docker/ ./docker/
USER node
ENV NODE_ENV=production
EXPOSE 7000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:7000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","docker/server.mjs"]
