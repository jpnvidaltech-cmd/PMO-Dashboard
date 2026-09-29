# backend/Dockerfile - Contenedor de producción para API Node.js Express
FROM node:20-alpine

# Directorio de trabajo en el contenedor
WORKDIR /app

# Instalar dependencias del proyecto
COPY package.json ./
RUN npm install --omit=dev

# Copiar el código fuente
COPY src/ ./src/

# Variables de entorno por defecto
ENV NODE_ENV=production
ENV PORT=3000

# Exponer el puerto del backend
EXPOSE 3000

# Comando de arranque
CMD ["node", "src/index.js"]
