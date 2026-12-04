# Imagen oficial de Node.js 22 LTS (soporta ejecución nativa de server.ts)
FROM node:22-slim

WORKDIR /app

# Instalar dependencias definidas en package.json (incluye Vite/Tailwind para el build)
COPY package.json ./
RUN npm install --no-audit --no-fund

# Copiar código fuente y compilar el frontend React/Vite hacia /app/dist
COPY . .
RUN npm run build

# Eliminar devDependencies para mantener la imagen ligera en Cloud Run
RUN npm prune --omit=dev

# Configuración de producción para Google Cloud Run
ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

# Arranca el servidor Express sirviendo las rutas /api/* y el frontend estático /dist
CMD ["npm", "start"]
