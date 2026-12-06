FROM node:22-alpine
WORKDIR /app
COPY index.html engine.js app.js style.css competition.html competition.js server.js career.js test-career.js ./
ENV PORT=8080 DATA_DIR=/data
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 8080 8081
CMD ["node","server.js"]
