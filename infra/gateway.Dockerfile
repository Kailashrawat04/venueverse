FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS ui
WORKDIR /web
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.js tsconfig.json ./
COPY src ./src
COPY public ./public
COPY server ./server
COPY scripts ./scripts
RUN npx tsc --noEmit && npm run stack
FROM maven:3.9.9-eclipse-temurin-21@sha256:3a4ab3276a087bf276f79cae96b1af04f53731bec53fb2e651aca79e4b10211e AS compile
WORKDIR /source
COPY backend/pom.xml .
COPY backend/src ./src
RUN --mount=type=cache,target=/root/.m2,sharing=locked mvn -B -ntp -Dmaven.test.skip=true package
FROM eclipse-temurin:21-jre-alpine@sha256:5d7689f47d670aca766b9503a70bccc2d73b4eb9221ae8f714ae958313c4ce70
WORKDIR /app
COPY --from=compile /source/target/venueverse-2.6.0.jar /app/vv.jar
COPY --from=ui /web/dist/client ./web
COPY infra/gateway.sh /app/gateway.sh
USER 10001:10001
ENV UNIT=gateway
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=55 -XX:ActiveProcessorCount=2 -XX:TieredStopAtLevel=1"
ENTRYPOINT ["sh","/app/gateway.sh"]
