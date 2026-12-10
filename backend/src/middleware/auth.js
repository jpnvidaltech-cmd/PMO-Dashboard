// backend/src/middleware/auth.js - Middleware de Autenticación y Autorización por Roles (RBAC)
const jwt = require('jsonwebtoken');
const db = require('../config/db');

const DEFAULT_JWT_SECRET = 'super_secret_dashmch_jwt_key_2026_change_in_production';
const JWT_SECRET = (process.env.JWT_SECRET || '').trim() || DEFAULT_JWT_SECRET;
if (!process.env.JWT_SECRET || JWT_SECRET === DEFAULT_JWT_SECRET) {
  console.warn('⚠️ [SEGURIDAD] JWT_SECRET está usando el valor por defecto o no fue definido. Configura un JWT_SECRET único y aleatorio en las variables de entorno.');
}
const IDLE_TIMEOUT_MINUTES = Math.max(1, parseInt(process.env.IDLE_TIMEOUT_MINUTES || '20', 10) || 20);

function esCuentaSuperadmin(userRow) {
  if (!userRow) return false;
  const superUser = (process.env.SUPERADMIN_USER || 'superadmin').trim().toLowerCase();
  return userRow.es_superadmin === true || String(userRow.username || '').trim().toLowerCase() === superUser;
}

function validarPoliticaPassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return 'La contraseña debe tener un mínimo de 8 caracteres.';
  }
  if (!/\d/.test(password)) {
    return 'La contraseña debe incluir al menos un número (0-9).';
  }
  if (!/[^A-Za-z0-9\s]/.test(password)) {
    return 'La contraseña debe incluir al menos un carácter especial (ej: !@#$%...).';
  }
  return null;
}

/**
 * Middleware para requerir autenticación mediante token JWT
 */
const requireAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        ok: false,
        error: 'Acceso no autorizado: No se proporcionó el token de sesión.',
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    // Verificar que el usuario continúe existiendo y esté activo
    const userRes = await db.query(
      'SELECT id, username, email, nombre_completo, rol, activo, COALESCE(es_superadmin, false) AS es_superadmin, ultima_actividad FROM usuarios WHERE id = $1',
      [decoded.id]
    );

    if (userRes.rows.length === 0 || !userRes.rows[0].activo) {
      return res.status(401).json({
        ok: false,
        error: 'Sesión inválida o cuenta desactivada. Por favor inicie sesión nuevamente.',
      });
    }

    const user = userRes.rows[0];
    const ahora = Date.now();
    const ultimaMs = user.ultima_actividad ? new Date(user.ultima_actividad).getTime() : ahora;

    if (user.ultima_actividad && (ahora - ultimaMs) > IDLE_TIMEOUT_MINUTES * 60 * 1000) {
      return res.status(401).json({
        ok: false,
        error: `Su sesión se cerró automáticamente por inactividad (${IDLE_TIMEOUT_MINUTES} minutos).`,
      });
    }

    // Refrescar timestamp de última actividad en DB (con throttle de 60s)
    if (!user.ultima_actividad || (ahora - ultimaMs) > 60000) {
      await db.query('UPDATE usuarios SET ultima_actividad = NOW() WHERE id = $1', [user.id]);
    }

    req.user = {
      ...user,
      es_superadmin: esCuentaSuperadmin(user),
    };
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        ok: false,
        error: 'Su sesión ha expirado. Ingrese nuevamente.',
      });
    }
    return res.status(401).json({
      ok: false,
      error: 'Token de autenticación inválido.',
    });
  }
};

/**
 * Middleware para restringir acceso a roles específicos
 * @param {string[]} allowedRoles - Array de roles permitidos ('admin', 'pmo', 'lector')
 */
const requireRole = (allowedRoles = []) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ ok: false, error: 'Usuario no autenticado.' });
    }

    if (!allowedRoles.includes(req.user.rol)) {
      return res.status(403).json({
        ok: false,
        error: `Acceso denegado: Su rol actual ('${req.user.rol}') no tiene permisos para realizar esta operación.`,
      });
    }

    next();
  };
};

/**
 * Registra una acción en la tabla auditoria_logs
 */
const registrarAuditoria = async (usuarioId, username, accion, entidad, entidadId, detalles = {}) => {
  try {
    await db.query(
      `INSERT INTO auditoria_logs (usuario_id, username, accion, entidad, entidad_id, detalles)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [usuarioId, username, accion, entidad, entidadId, JSON.stringify(detalles)]
    );
  } catch (err) {
    console.error('Error registrando auditoría:', err.message);
  }
};

module.exports = {
  requireAuth,
  requireRole,
  registrarAuditoria,
  esCuentaSuperadmin,
  validarPoliticaPassword,
  JWT_SECRET,
};
