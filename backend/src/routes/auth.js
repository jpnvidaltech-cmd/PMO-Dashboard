// backend/src/routes/auth.js - Rutas de Autenticación y Perfil de Usuario
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const db = require('../config/db');
const { requireAuth, registrarAuditoria, esCuentaSuperadmin, validarPoliticaPassword, JWT_SECRET } = require('../middleware/auth');

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '12h';

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    error: 'Demasiados intentos fallidos de inicio de sesión. Por seguridad, aguarde 15 minutos antes de reintentar.',
  },
});

/**
 * POST /api/auth/login
 * Iniciar sesión con username/email y contraseña
 */
router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        ok: false,
        error: 'Debe ingresar nombre de usuario/correo y contraseña.',
      });
    }

    const trimmedUser = username.trim().toLowerCase();

    // Buscar por username o email
    const query = `
      SELECT id, username, email, password_hash, nombre_completo, rol, activo, COALESCE(es_superadmin, false) AS es_superadmin 
      FROM usuarios 
      WHERE LOWER(username) = $1 OR LOWER(email) = $1
    `;
    const result = await db.query(query, [trimmedUser]);

    if (result.rows.length === 0) {
      return res.status(401).json({
        ok: false,
        error: 'Credenciales inválidas. Verifique su usuario y contraseña.',
      });
    }

    const user = result.rows[0];

    if (!user.activo) {
      return res.status(403).json({
        ok: false,
        error: 'Su cuenta se encuentra inactiva. Comuníquese con el administrador.',
      });
    }

    // Comparar contraseña con el hash bcrypt
    const passwordValida = await bcrypt.compare(password, user.password_hash);
    if (!passwordValida) {
      return res.status(401).json({
        ok: false,
        error: 'Credenciales inválidas. Verifique su usuario y contraseña.',
      });
    }

    // Generar token JWT firmado
    const tokenPayload = {
      id: user.id,
      username: user.username,
      nombre_completo: user.nombre_completo,
      rol: user.rol,
    };

    const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

    await db.query('UPDATE usuarios SET ultima_actividad = NOW() WHERE id = $1', [user.id]);

    // Registrar en auditoría
    await registrarAuditoria(user.id, user.username, 'LOGIN', 'auth', String(user.id), {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return res.json({
      ok: true,
      message: `Bienvenido, ${user.nombre_completo}`,
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        nombre_completo: user.nombre_completo,
        rol: user.rol,
        es_superadmin: esCuentaSuperadmin(user),
      },
    });
  } catch (err) {
    console.error('Error en /api/auth/login:', err);
    return res.status(500).json({
      ok: false,
      error: 'Error interno del servidor al procesar el inicio de sesión.',
    });
  }
});

/**
 * GET /api/auth/me
 * Obtener perfil del usuario autenticado actualmente
 */
router.get('/me', requireAuth, async (req, res) => {
  return res.json({
    ok: true,
    user: req.user,
  });
});

/**
 * POST /api/auth/cambiar-password
 * Cambiar la contraseña del propio usuario conectado
 */
router.post('/cambiar-password', requireAuth, async (req, res) => {
  try {
    const { passwordActual, nuevaPassword } = req.body;

    if (!passwordActual || !nuevaPassword) {
      return res.status(400).json({
        ok: false,
        error: 'Debe ingresar la contraseña actual y la nueva contraseña.',
      });
    }

    const errPolitica = validarPoliticaPassword(nuevaPassword);
    if (errPolitica) {
      return res.status(400).json({
        ok: false,
        error: errPolitica,
      });
    }

    // Obtener hash actual
    const userRes = await db.query('SELECT password_hash FROM usuarios WHERE id = $1', [req.user.id]);
    const esValida = await bcrypt.compare(passwordActual, userRes.rows[0].password_hash);

    if (!esValida) {
      return res.status(400).json({
        ok: false,
        error: 'La contraseña actual ingresada es incorrecta.',
      });
    }

    const nuevoHash = await bcrypt.hash(nuevaPassword, 10);
    await db.query('UPDATE usuarios SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
      nuevoHash,
      req.user.id,
    ]);

    await registrarAuditoria(req.user.id, req.user.username, 'CHANGE_PASSWORD', 'usuarios', String(req.user.id));

    return res.json({
      ok: true,
      message: 'Contraseña actualizada exitosamente.',
    });
  } catch (err) {
    console.error('Error al cambiar contraseña:', err);
    return res.status(500).json({
      ok: false,
      error: 'Error al cambiar la contraseña.',
    });
  }
});

module.exports = router;
