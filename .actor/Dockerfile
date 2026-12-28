# The Actor is the same code as the site and the CLI: lib/ + data/ + packs/,
# with actor/main.js as the entry point. Built from the repository root.
FROM apify/actor-node:22

COPY --chown=myuser:myuser package*.json ./
RUN npm --quiet set progress=false \
 && npm ci --omit=dev --no-audit --no-fund \
 && echo "Installed NPM packages:" && (npm list --omit=dev --all || true) \
 && echo "Node.js version:" && node --version \
 && echo "NPM version:" && npm --version

COPY --chown=myuser:myuser . ./

CMD npm start --silent
