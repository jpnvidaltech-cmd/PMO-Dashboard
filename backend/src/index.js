// backend/src/index.js - Punto de Entrada de la API REST DashMCH-Server
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { inicializarBaseDeDatos } = require('./services/seedService');
const authRoutes = require('./routes/auth');
const proyectosRoutes = require('./routes/proyectos');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3000;

// Configuración de Middlewares globales
app.use(cors({
  origin: '*', // Permitir conexiones desde cualquier host/frontend
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Ruta de comprobación de salud (Healthcheck)
app.get('/api/health', (req, res) => {
  res.json({
    status: 'UP',
    servicio: 'DashMCH-Server Backend API',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Montaje de Rutas de la API
app.use('/api/auth', authRoutes);
app.use('/api/proyectos', proyectosRoutes);
app.use('/api/admin', adminRoutes);

// Manejo de rutas no encontradas (404)
app.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
  });
});

// Manejo global de excepciones no controladas
app.use((err, req, res, next) => {
  console.error('Error no controlado en la aplicación:', err);
  res.status(500).json({
    ok: false,
    error: 'Ocurrió un error inesperado en el servidor.',
  });
});

// Inicialización del servidor y verificación de Base de Datos
app.listen(PORT, async () => {
  console.log(`====================================================`);
  console.log(`🚀 DashMCH-Server Backend escuchando en puerto ${PORT}`);
  console.log(`📡 URL API: http://localhost:${PORT}/api/`);
  console.log(`====================================================`);

  // Intentar conectar e inicializar base de datos con reintentos
  const reintentarConexion = async (intentosRestantes = 10, esperaMs = 3000) => {
    try {
      await inicializarBaseDeDatos();
    } catch (e) {
      if (intentosRestantes > 0) {
        console.warn(`⏳ Esperando a PostgreSQL... Reintentando en ${esperaMs / 1000}s (${intentosRestantes} intentos restantes)`);
        setTimeout(() => reintentarConexion(intentosRestantes - 1, esperaMs), esperaMs);
      } else {
        console.error('❌ No fue posible conectar con la base de datos PostgreSQL tras múltiples intentos.');
      }
    }
  };

  reintentarConexion();
});
