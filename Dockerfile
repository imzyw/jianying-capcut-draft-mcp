FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY bin ./bin
COPY src ./src
COPY examples ./examples
ENTRYPOINT ["node", "/app/bin/mcp-server.mjs"]
