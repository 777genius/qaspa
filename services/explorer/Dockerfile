FROM node:20-alpine AS development-dependencies-env
COPY . /app
WORKDIR /app
RUN npm ci

FROM node:20-alpine AS production-dependencies-env
COPY ./package.json package-lock.json /app/
WORKDIR /app
RUN npm ci --omit=dev

FROM node:20-alpine AS build-env
COPY . /app/
COPY --from=development-dependencies-env /app/node_modules /app/node_modules
WORKDIR /app

# Build-time env for Vite
ARG VITE_API_BASE
ARG VITE_SOCKET_URL
ARG VITE_NETWORK_ID
ARG VITE_ADDRESS_PREFIX
ARG VITE_ENABLE_STEALTH
ENV VITE_API_BASE=$VITE_API_BASE
ENV VITE_SOCKET_URL=$VITE_SOCKET_URL
ENV VITE_NETWORK_ID=$VITE_NETWORK_ID
ENV VITE_ADDRESS_PREFIX=$VITE_ADDRESS_PREFIX
ENV VITE_ENABLE_STEALTH=$VITE_ENABLE_STEALTH

RUN npm run build

FROM node:20-alpine
COPY ./package.json package-lock.json /app/
COPY --from=production-dependencies-env /app/node_modules /app/node_modules
COPY --from=build-env /app/build /app/build
WORKDIR /app

EXPOSE 3000

CMD ["npm", "run", "start"]