# AsaaseCheck as a container: works on Render, Railway, Fly.io, Google Cloud Run, Azure, or any server with Docker.
#   docker build -t asaasecheck .
#   docker run -p 8080:80 asaasecheck      → http://localhost:8080
FROM nginx:1.27-alpine
COPY deploy/nginx/docker.conf /etc/nginx/conf.d/default.conf
COPY index.html manifest.webmanifest sw.js /usr/share/nginx/html/
COPY css   /usr/share/nginx/html/css
COPY js    /usr/share/nginx/html/js
COPY lib   /usr/share/nginx/html/lib
COPY data  /usr/share/nginx/html/data
COPY icons /usr/share/nginx/html/icons
EXPOSE 80
