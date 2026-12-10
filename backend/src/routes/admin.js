// backend/src/routes/admin.js - Rutas de Administración de Usuarios y Auditoría (Solo Admin)
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { requireAuth, requireRole, registrarAuditoria, esCuentaSuperadmin, validarPoliticaPassword } = require('../middleware/auth');

// Todas las rutas de este router requieren rol de Administrador
router.use(requireAuth, requireRole(['admin']));

/**
 * GET /api/admin/usuarios
 * Listar todos los usuarios
 */
router.get('/usuarios', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT id, username, email, nombre_completo, rol, activo, COALESCE(es_superadmin, false) AS es_superadmin, created_at, updated_at
      FROM usuarios
      ORDER BY id ASC
    `);

    const solicitanteEsSuper = esCuentaSuperadmin(req.user);
    const data = solicitanteEsSuper
      ? result.rows
      : result.rows.filter(u => !esCuentaSuperadmin(u));

    return res.json({ ok: true, data });
  } catch (err) {
    console.error('Error al listar usuarios:', err);
    return res.status(500).json({ ok: false, error: 'Error al recuperar usuarios.' });
  }
});

/**
 * POST /api/admin/usuarios
 * Crear una nueva cuenta de usuario
 */
router.post('/usuarios', async (req, res) => {
  try {
    const { username, email, password, nombreCompleto, rol } = req.body;

    if (!username || !email || !password || !nombreCompleto || !rol) {
      return res.status(400).json({
        ok: false,
        error: 'Todos los campos son obligatorios: username, email, password, nombreCompleto, rol.',
      });
    }

    if (!['admin', 'pmo', 'lector'].includes(rol)) {
      return res.status(400).json({
        ok: false,
        error: "El rol especificado es inválido. Valores permitidos: 'admin', 'pmo', 'lector'.",
      });
    }

    const errPolitica = validarPoliticaPassword(password);
    if (errPolitica) {
      return res.status(400).json({ ok: false, error: errPolitica });
    }

    const superUser = (process.env.SUPERADMIN_USER || 'superadmin').trim().toLowerCase();
    if (username.trim().toLowerCase() === superUser) {
      return res.status(403).json({ ok: false, error: 'El nombre de usuario reservado para Superadmin no puede ser creado manualmente.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const query = `
      INSERT INTO usuarios (username, email, password_hash, nombre_completo, rol, activo)
      VALUES ($1, $2, $3, $4, $5, true)
      RETURNING id, username, email, nombre_completo, rol, activo, created_at
    `;

    const result = await db.query(query, [
      username.trim().toLowerCase(),
      email.trim().toLowerCase(),
      passwordHash,
      nombreCompleto.trim(),
      rol,
    ]);

    const nuevoUsuario = result.rows[0];

    await registrarAuditoria(req.user.id, req.user.username, 'CREATE_USER', 'usuarios', String(nuevoUsuario.id), {
      username: nuevoUsuario.username,
      rol: nuevoUsuario.rol,
    });

    return res.status(201).json({
      ok: true,
      message: `Usuario '${nuevoUsuario.username}' creado exitosamente.`,
      data: nuevoUsuario,
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({
        ok: false,
        error: 'El nombre de usuario o correo electrónico ya se encuentra registrado.',
      });
    }
    console.error('Error al crear usuario:', err);
    return res.status(500).json({ ok: false, error: 'Error al registrar el usuario en el sistema.' });
  }
});

/**
 * PUT /api/admin/usuarios/:id/estado
 * Activar o desactivar usuario
 */
router.put('/usuarios/:id/estado', async (req, res) => {
  try {
    const { id } = req.params;
    const { activo } = req.body;

    if (typeof activo !== 'boolean') {
      return res.status(400).json({ ok: false, error: "El campo 'activo' debe ser true o false." });
    }

    if (parseInt(id, 10) === req.user.id && !activo) {
      return res.status(400).json({ ok: false, error: 'No puede desactivar su propia cuenta de administrador.' });
    }

    const targetCheck = await db.query('SELECT id, username, COALESCE(es_superadmin, false) AS es_superadmin FROM usuarios WHERE id = $1', [id]);
    if (targetCheck.rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'Usuario no encontrado.' });
    }
    if (esCuentaSuperadmin(targetCheck.rows[0]) && !esCuentaSuperadmin(req.user)) {
      await registrarAuditoria(req.user.id, req.user.username, 'BLOCKED_SUPERADMIN_STATE', 'usuarios', String(id));
      return res.status(403).json({ ok: false, error: 'Acceso denegado: No tiene permisos para modificar el estado de una cuenta Superadmin.' });
    }

    const result = await db.query(
      'UPDATE usuarios SET activo = $1, updated_at = NOW() WHERE id = $2 RETURNING id, username, activo',
      [activo, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'Usuario no encontrado.' });
    }

    const u = result.rows[0];
    await registrarAuditoria(req.user.id, req.user.username, activo ? 'ACTIVATE_USER' : 'DEACTIVATE_USER', 'usuarios', String(id));

    return res.json({
      ok: true,
      message: `Estado de cuenta de '${u.username}' actualizado a: ${activo ? 'Activo' : 'Inactivo'}.`,
      data: u,
    });
  } catch (err) {
    console.error('Error al actualizar estado de usuario:', err);
    return res.status(500).json({ ok: false, error: 'Error al cambiar estado del usuario.' });
  }
});

/**
 * PUT /api/admin/usuarios/:id/reset-password
 * Restablecer contraseña de cualquier usuario
 */
router.put('/usuarios/:id/reset-password', async (req, res) => {
  try {
    const { id } = req.params;
    const { nuevaPassword } = req.body;

    const errPolitica = validarPoliticaPassword(nuevaPassword);
    if (errPolitica) {
      return res.status(400).json({ ok: false, error: errPolitica });
    }

    const targetCheck = await db.query('SELECT id, username, COALESCE(es_superadmin, false) AS es_superadmin FROM usuarios WHERE id = $1', [id]);
    if (targetCheck.rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'Usuario no encontrado.' });
    }
    if (esCuentaSuperadmin(targetCheck.rows[0]) && !esCuentaSuperadmin(req.user)) {
      await registrarAuditoria(req.user.id, req.user.username, 'BLOCKED_SUPERADMIN_RESET', 'usuarios', String(id));
      return res.status(403).json({ ok: false, error: 'Acceso denegado: No tiene permisos para restablecer la contraseña de una cuenta Superadmin.' });
    }

    const hash = await bcrypt.hash(nuevaPassword, 10);
    const result = await db.query(
      'UPDATE usuarios SET password_hash = $1, updated_at = NOW() WHERE id = $2 RETURNING id, username',
      [hash, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'Usuario no encontrado.' });
    }

    await registrarAuditoria(req.user.id, req.user.username, 'RESET_PASSWORD', 'usuarios', String(id));

    return res.json({
      ok: true,
      message: `Contraseña restablecida correctamente para '${result.rows[0].username}'.`,
    });
  } catch (err) {
    console.error('Error al resetear clave:', err);
    return res.status(500).json({ ok: false, error: 'Error al restablecer la contraseña.' });
  }
});

/**
 * GET /api/admin/auditoria
 * Consultar los últimos registros del log de auditoría
 */
router.get('/auditoria', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit || '100', 10);
    const result = await db.query(
      'SELECT * FROM auditoria_logs ORDER BY created_at DESC LIMIT $1',
      [limit]
    );
    return res.json({ ok: true, data: result.rows });
  } catch (err) {
    console.error('Error al consultar auditoría:', err);
    return res.status(500).json({ ok: false, error: 'Error al consultar logs de auditoría.' });
  }
});

module.exports = router;
