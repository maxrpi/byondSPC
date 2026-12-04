FROM nginx:alpine
COPY index.html /usr/share/nginx/html/index.html
COPY engine.js /usr/share/nginx/html/engine.js
COPY app.js /usr/share/nginx/html/app.js
COPY style.css /usr/share/nginx/html/style.css
EXPOSE 80
