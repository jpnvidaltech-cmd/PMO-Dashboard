# frontend/Dockerfile - Imagen Nginx con archivos estáticos y reverse proxy integrados
FROM nginx:alpine

# Copiar archivos estáticos del frontend y configuración de Nginx
COPY frontend/ /usr/share/nginx/html/
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf

# Garantizar permisos de lectura para Nginx
RUN chmod -R a+rX /usr/share/nginx/html

EXPOSE 80
