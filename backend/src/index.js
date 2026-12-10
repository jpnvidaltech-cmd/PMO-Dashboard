// backend/src/index.js - Punto de Entrada de la API REST DashMCH-Server
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const { inicializarBaseDeDatos } = require('./services/seedService');
const authRoutes = require('./routes/auth');
const proyectosRoutes = require('./routes/proyectos');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3000;

// Confiar en el proxy inverso (Nginx / EasyPanel / Dokploy) para leer IP real del cliente
app.set('trust proxy', 1);

// Cabeceras HTTP de seguridad
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

// Configuración de CORS (compatible con same-origin vía Nginx y orígenes explícitos en CORS_ORIGIN)
const corsOriginsEnv = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    // Peticiones same-origin / server-to-server / curl no envían header Origin
    if (!origin) return callback(null, true);
    if (corsOriginsEnv.length > 0) {
      return callback(null, corsOriginsEnv.includes(origin));
    }
    // Sin CORS_ORIGIN explícito: permitir localhost en desarrollo; en producción solo same-origin (sin CORS externo)
    if (process.env.NODE_ENV !== 'production' || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Limitador general de peticiones a la API
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Demasiadas solicitudes. Intente nuevamente en unos instantes.' },
});
app.use('/api/', apiLimiter);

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
