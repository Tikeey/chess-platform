FROM node:24-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

EXPOSE 5173

# node_modules lives in a named volume that a rebuild does not refresh, so sync it
# with package-lock.json on every start (fast when nothing changed).
CMD ["sh", "-c", "npm install --no-audit --no-fund && npm run dev -- --host 0.0.0.0"]
