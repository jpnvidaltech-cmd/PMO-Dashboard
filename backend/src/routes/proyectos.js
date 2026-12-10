// backend/src/routes/proyectos.js - Rutas CRUD y gestión de Iniciativas con RBAC
const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { requireAuth, requireRole, registrarAuditoria } = require('../middleware/auth');

// Funciones auxiliares para formato
function formatearProyectoRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    codigo: row.codigo,
    proyecto: row.proyecto,
    expediente: row.expediente || '',
    tipo: row.tipo || 'Desarrollo',
    area: row.area || 'Trabajo',
    fecha: row.fecha ? row.fecha.toISOString().split('T')[0] : '',
    fechaLimite: row.fecha_limite ? row.fecha_limite.toISOString().split('T')[0] : '',
    estado: row.estado || 'Relevamiento',
    estadoManual: Boolean(row.estado_manual),
    prioridad: row.prioridad || 'Media',
    complejidad: row.complejidad || 'Media',
    solicitante: row.solicitante || '',
    responsable: row.responsable || '',
    dependencias: row.dependencias || '',
    proveedorExterno: row.proveedor_externo || '',
    riesgos: row.riesgos || '',
    proximoHito: row.proximo_hito || '',
    proximoPaso: row.proximo_paso || '',
    descripcion: row.descripcion || '',
    hitos: typeof row.hitos === 'object' && row.hitos !== null ? row.hitos : {
      relevamiento: false,
      funcional: false,
      desarrollo: false,
      testeo: false,
      produccion: false,
    },
    tickets: Array.isArray(row.tickets) ? row.tickets : [],
    gantt: row.gantt || null,
    origen: row.origen || 'manual',
    plannerId: row.planner_id || null,
    creadoPor: row.creado_por,
    actualizadoPor: row.actualizado_por,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Genera el siguiente código secuencial REQ-XX
 */
async function generarSiguienteCodigo() {
  const res = await db.query('SELECT codigo FROM proyectos');
  let maxNum = 0;
  for (const r of res.rows) {
    if (r.codigo) {
      const m = r.codigo.match(/\d+/);
      if (m) {
        const n = parseInt(m[0], 10);
        if (!isNaN(n) && n > maxNum && n < 100000) maxNum = n;
      }
    }
  }
  return `REQ-${String(maxNum + 1).padStart(2, '0')}`;
}

/**
 * GET /api/proyectos
 * Lista todos los proyectos (Permitido para admin, pmo y lector)
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT * FROM proyectos 
      ORDER BY 
        CASE 
          WHEN codigo ~ '^REQ-[0-9]+$' THEN CAST(SUBSTRING(codigo FROM 5) AS INTEGER)
          ELSE 999999
        END ASC,
        created_at ASC
    `);

    const proyectos = result.rows.map(formatearProyectoRow);
    return res.json({
      ok: true,
      total: proyectos.length,
      data: proyectos,
    });
  } catch (err) {
    console.error('Error al obtener proyectos:', err);
    return res.status(500).json({ ok: false, error: 'Error al recuperar proyectos de la base de datos.' });
  }
});

/**
 * GET /api/proyectos/:id
 * Obtener un proyecto específico por ID
 */
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query('SELECT * FROM proyectos WHERE id = $1', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'Proyecto no encontrado.' });
    }
    return res.json({ ok: true, data: formatearProyectoRow(result.rows[0]) });
  } catch (err) {
    console.error('Error al obtener proyecto por id:', err);
    return res.status(500).json({ ok: false, error: 'Error al consultar la iniciativa.' });
  }
});

/**
 * POST /api/proyectos
 * Crear un nuevo requerimiento / iniciativa (Solo admin y pmo)
 */
router.post('/', requireAuth, requireRole(['admin', 'pmo']), async (req, res) => {
  try {
    const p = req.body;

    if (!p.proyecto || !p.proyecto.trim()) {
      return res.status(400).json({ ok: false, error: 'El nombre del proyecto es obligatorio.' });
    }

    const id = p.id && p.id.trim() ? p.id.trim() : `proj-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
    let codigo = p.codigo && p.codigo.trim() ? p.codigo.trim() : null;

    if (!codigo) {
      codigo = await generarSiguienteCodigo();
    }

    const query = `
      INSERT INTO proyectos (
        id, codigo, proyecto, expediente, tipo, area, fecha, fecha_limite,
        estado, estado_manual, prioridad, complejidad, solicitante, responsable, dependencias,
        proveedor_externo, riesgos, proximo_hito, proximo_paso, descripcion, hitos, tickets,
        origen, planner_id, creado_por, actualizado_por
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $25
      ) RETURNING *
    `;

    const hitosJson = JSON.stringify(p.hitos || {
      relevamiento: false,
      funcional: false,
      desarrollo: false,
      testeo: false,
      produccion: false,
    });

    const ticketsJson = JSON.stringify(Array.isArray(p.tickets) ? p.tickets : []);

    const values = [
      id,
      codigo,
      p.proyecto.trim(),
      p.expediente ? p.expediente.trim() : null,
      p.tipo || 'Desarrollo',
      p.area || 'Trabajo',
      p.fecha || null,
      p.fechaLimite || null,
      p.estado || 'Relevamiento',
      Boolean(p.estadoManual),
      p.prioridad || 'Media',
      p.complejidad || 'Media',
      p.solicitante ? p.solicitante.trim() : null,
      p.responsable ? p.responsable.trim() : null,
      p.dependencias ? p.dependencias.trim() : null,
      p.proveedorExterno ? p.proveedorExterno.trim() : null,
      p.riesgos ? p.riesgos.trim() : null,
      p.proximoHito ? p.proximoHito.trim() : null,
      p.proximoPaso ? p.proximoPaso.trim() : null,
      p.descripcion ? p.descripcion.trim() : null,
      hitosJson,
      ticketsJson,
      p.origen || 'manual',
      p.plannerId ? String(p.plannerId).trim() : null,
      req.user.id,
    ];

    const result = await db.query(query, values);
    const nuevoProyecto = formatearProyectoRow(result.rows[0]);

    await registrarAuditoria(req.user.id, req.user.username, 'CREATE_PROJECT', 'proyectos', id, {
      codigo,
      proyecto: p.proyecto,
    });

    return res.status(201).json({
      ok: true,
      message: `Iniciativa '${codigo} - ${p.proyecto}' creada exitosamente.`,
      data: nuevoProyecto,
    });
  } catch (err) {
    console.error('Error al crear proyecto:', err);
    return res.status(500).json({ ok: false, error: 'Error al registrar el proyecto en la base de datos.' });
  }
});

/**
 * PUT /api/proyectos/:id
 * Actualizar una iniciativa existente (Solo admin y pmo)
 */
router.put('/:id', requireAuth, requireRole(['admin', 'pmo']), async (req, res) => {
  try {
    const { id } = req.params;
    const p = req.body;

    const check = await db.query('SELECT * FROM proyectos WHERE id = $1', [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'El proyecto que intenta actualizar no existe.' });
    }

    const anterior = check.rows[0];

    const query = `
      UPDATE proyectos SET
        codigo = COALESCE($1, codigo),
        proyecto = COALESCE($2, proyecto),
        expediente = $3,
        tipo = COALESCE($4, tipo),
        area = COALESCE($5, area),
        fecha = $6,
        fecha_limite = $7,
        estado = COALESCE($8, estado),
        prioridad = COALESCE($9, prioridad),
        complejidad = COALESCE($10, complejidad),
        solicitante = $11,
        responsable = $12,
        dependencias = $13,
        proveedor_externo = $14,
        riesgos = $15,
        proximo_hito = $16,
        proximo_paso = $17,
        descripcion = $18,
        hitos = COALESCE($19, hitos),
        tickets = COALESCE($20, tickets),
        origen = COALESCE($21, origen),
        planner_id = COALESCE($22, planner_id),
        estado_manual = COALESCE($23, estado_manual),
        actualizado_por = $24,
        updated_at = NOW()
      WHERE id = $25
      RETURNING *
    `;

    const hitosJson = p.hitos ? JSON.stringify(p.hitos) : null;
    const ticketsJson = p.tickets ? JSON.stringify(p.tickets) : null;

    const values = [
      p.codigo ? p.codigo.trim() : null,
      p.proyecto ? p.proyecto.trim() : null,
      p.expediente !== undefined ? (p.expediente ? p.expediente.trim() : null) : anterior.expediente,
      p.tipo || null,
      p.area || null,
      p.fecha || null,
      p.fechaLimite || null,
      p.estado || null,
      p.prioridad || null,
      p.complejidad || null,
      p.solicitante !== undefined ? (p.solicitante ? p.solicitante.trim() : null) : anterior.solicitante,
      p.responsable !== undefined ? (p.responsable ? p.responsable.trim() : null) : anterior.responsable,
      p.dependencias !== undefined ? (p.dependencias ? p.dependencias.trim() : null) : anterior.dependencias,
      p.proveedorExterno !== undefined ? (p.proveedorExterno ? p.proveedorExterno.trim() : null) : anterior.proveedor_externo,
      p.riesgos !== undefined ? (p.riesgos ? p.riesgos.trim() : null) : anterior.riesgos,
      p.proximoHito !== undefined ? (p.proximoHito ? p.proximoHito.trim() : null) : anterior.proximo_hito,
      p.proximoPaso !== undefined ? (p.proximoPaso ? p.proximoPaso.trim() : null) : anterior.proximo_paso,
      p.descripcion !== undefined ? (p.descripcion ? p.descripcion.trim() : null) : anterior.descripcion,
      hitosJson,
      ticketsJson,
      p.origen || null,
      p.plannerId !== undefined ? (p.plannerId ? String(p.plannerId).trim() : null) : null,
      p.estadoManual !== undefined ? Boolean(p.estadoManual) : null,
      req.user.id,
      id,
    ];

    const result = await db.query(query, values);
    const actualizado = formatearProyectoRow(result.rows[0]);

    await registrarAuditoria(req.user.id, req.user.username, 'UPDATE_PROJECT', 'proyectos', id, {
      codigo: actualizado.codigo,
      proyecto: actualizado.proyecto,
    });

    return res.json({
      ok: true,
      message: `Iniciativa '${actualizado.codigo}' actualizada con éxito.`,
      data: actualizado,
    });
  } catch (err) {
    console.error('Error al actualizar proyecto:', err);
    return res.status(500).json({ ok: false, error: 'Error al actualizar el proyecto.' });
  }
});

/**
 * PATCH /api/proyectos/:id/hitos
 * Actualizar exclusivamente los hitos Kanban (Solo admin y pmo)
 */
router.patch('/:id/hitos', requireAuth, requireRole(['admin', 'pmo']), async (req, res) => {
  try {
    const { id } = req.params;
    const { hitos } = req.body;

    if (!hitos || typeof hitos !== 'object') {
      return res.status(400).json({ ok: false, error: 'Debe proporcionar el objeto de hitos válido.' });
    }

    const result = await db.query(`
      UPDATE proyectos 
      SET hitos = $1, actualizado_por = $2, updated_at = NOW() 
      WHERE id = $3 
      RETURNING *
    `, [JSON.stringify(hitos), req.user.id, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'Proyecto no encontrado.' });
    }

    const actualizado = formatearProyectoRow(result.rows[0]);
    await registrarAuditoria(req.user.id, req.user.username, 'UPDATE_HITOS', 'proyectos', id, { hitos });

    return res.json({ ok: true, data: actualizado });
  } catch (err) {
    console.error('Error al actualizar hitos:', err);
    return res.status(500).json({ ok: false, error: 'Error al actualizar los hitos del proyecto.' });
  }
});

/**
 * PATCH /api/proyectos/:id/tickets
 * Actualizar la lista de tickets de sistemas (Solo admin y pmo)
 */
router.patch('/:id/tickets', requireAuth, requireRole(['admin', 'pmo']), async (req, res) => {
  try {
    const { id } = req.params;
    const { tickets } = req.body;

    if (!Array.isArray(tickets)) {
      return res.status(400).json({ ok: false, error: 'Los tickets deben ser un array de textos/códigos.' });
    }

    const result = await db.query(`
      UPDATE proyectos 
      SET tickets = $1, actualizado_por = $2, updated_at = NOW() 
      WHERE id = $3 
      RETURNING *
    `, [JSON.stringify(tickets), req.user.id, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'Proyecto no encontrado.' });
    }

    const actualizado = formatearProyectoRow(result.rows[0]);
    await registrarAuditoria(req.user.id, req.user.username, 'UPDATE_TICKETS', 'proyectos', id, { tickets });

    return res.json({ ok: true, data: actualizado });
  } catch (err) {
    console.error('Error al actualizar tickets:', err);
    return res.status(500).json({ ok: false, error: 'Error al actualizar los tickets del proyecto.' });
  }
});

/**
 * PATCH /api/proyectos/:id/gantt
 * Guardar o eliminar el cronograma Gantt de un proyecto (Solo admin y pmo)
 */
router.patch('/:id/gantt', requireAuth, requireRole(['admin', 'pmo']), async (req, res) => {
  try {
    const { id } = req.params;
    const { gantt } = req.body;

    if (gantt !== null && (typeof gantt !== 'object' || Array.isArray(gantt))) {
      return res.status(400).json({ ok: false, error: 'El objeto Gantt debe ser válido o null para eliminar.' });
    }

    const ganttJson = gantt ? JSON.stringify(gantt) : null;
    const result = await db.query(`
      UPDATE proyectos 
      SET gantt = $1, actualizado_por = $2, updated_at = NOW() 
      WHERE id = $3 
      RETURNING *
    `, [ganttJson, req.user.id, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'Proyecto no encontrado.' });
    }

    const actualizado = formatearProyectoRow(result.rows[0]);
    await registrarAuditoria(req.user.id, req.user.username, gantt ? 'UPDATE_GANTT' : 'DELETE_GANTT', 'proyectos', id, {
      tareas: gantt && Array.isArray(gantt.items) ? gantt.items.length : 0,
    });

    return res.json({ ok: true, data: actualizado });
  } catch (err) {
    console.error('Error al actualizar Gantt:', err);
    return res.status(500).json({ ok: false, error: 'Error al guardar el Gantt del proyecto.' });
  }
});

/**
 * DELETE /api/proyectos/:id
 * Eliminar una iniciativa (Solo admin y pmo)
 */
router.delete('/:id', requireAuth, requireRole(['admin', 'pmo']), async (req, res) => {
  try {
    const { id } = req.params;

    const check = await db.query('SELECT codigo, proyecto FROM proyectos WHERE id = $1', [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'El proyecto a eliminar no fue encontrado.' });
    }

    const { codigo, proyecto } = check.rows[0];

    await db.query('DELETE FROM proyectos WHERE id = $1', [id]);

    await registrarAuditoria(req.user.id, req.user.username, 'DELETE_PROJECT', 'proyectos', id, {
      codigo,
      proyecto,
    });

    return res.json({
      ok: true,
      message: `Iniciativa '${codigo} - ${proyecto}' eliminada con éxito.`,
    });
  } catch (err) {
    console.error('Error al eliminar proyecto:', err);
    return res.status(500).json({ ok: false, error: 'Error al eliminar el proyecto.' });
  }
});

/**
 * POST /api/proyectos/batch-import
 * Importación masiva (desde Copilot u origen de datos externo)
 */
router.post('/batch-import', requireAuth, requireRole(['admin', 'pmo']), async (req, res) => {
  try {
    const items = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ ok: false, error: 'Se esperaba un array de iniciativas para importar.' });
    }

    let insertados = 0;
    for (const p of items) {
      if (!p.proyecto) continue;
      const id = p.id || `proj-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
      let codigo = p.codigo || (await generarSiguienteCodigo());

      await db.query(`
        INSERT INTO proyectos (
          id, codigo, proyecto, expediente, tipo, area, fecha, fecha_limite,
          estado, estado_manual, prioridad, complejidad, solicitante, responsable, dependencias,
          proveedor_externo, riesgos, proximo_hito, proximo_paso, descripcion, hitos, tickets, gantt,
          origen, planner_id, creado_por, actualizado_por
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $26
        ) ON CONFLICT (id) DO UPDATE SET
          proyecto = EXCLUDED.proyecto,
          expediente = EXCLUDED.expediente,
          tipo = EXCLUDED.tipo,
          area = EXCLUDED.area,
          fecha = EXCLUDED.fecha,
          fecha_limite = EXCLUDED.fecha_limite,
          estado = EXCLUDED.estado,
          estado_manual = EXCLUDED.estado_manual,
          prioridad = EXCLUDED.prioridad,
          complejidad = EXCLUDED.complejidad,
          solicitante = EXCLUDED.solicitante,
          responsable = EXCLUDED.responsable,
          dependencias = EXCLUDED.dependencias,
          proveedor_externo = EXCLUDED.proveedor_externo,
          riesgos = EXCLUDED.riesgos,
          proximo_hito = EXCLUDED.proximo_hito,
          proximo_paso = EXCLUDED.proximo_paso,
          descripcion = EXCLUDED.descripcion,
          hitos = EXCLUDED.hitos,
          tickets = EXCLUDED.tickets,
          gantt = COALESCE(EXCLUDED.gantt, proyectos.gantt),
          origen = COALESCE(EXCLUDED.origen, proyectos.origen),
          planner_id = COALESCE(EXCLUDED.planner_id, proyectos.planner_id),
          actualizado_por = EXCLUDED.actualizado_por,
          updated_at = NOW()
      `, [
        id,
        codigo,
        p.proyecto,
        p.expediente || null,
        p.tipo || 'Desarrollo',
        p.area || 'Trabajo',
        p.fecha || null,
        p.fechaLimite || null,
        p.estado || 'Relevamiento',
        Boolean(p.estadoManual),
        p.prioridad || 'Media',
        p.complejidad || 'Media',
        p.solicitante || null,
        p.responsable || null,
        p.dependencias || null,
        p.proveedorExterno || null,
        p.riesgos || null,
        p.proximoHito || null,
        p.proximoPaso || null,
        p.descripcion || null,
        JSON.stringify(p.hitos || { relevamiento: false, funcional: false, desarrollo: false, testeo: false, produccion: false }),
        JSON.stringify(p.tickets || []),
        p.gantt ? JSON.stringify(p.gantt) : null,
        p.origen || 'manual',
        p.plannerId ? String(p.plannerId).trim() : null,
        req.user.id,
      ]);
      insertados++;
    }

    await registrarAuditoria(req.user.id, req.user.username, 'BATCH_IMPORT', 'proyectos', null, { cantidad: insertados });

    return res.json({
      ok: true,
      message: `Se importaron ${insertados} iniciativas con éxito.`,
    });
  } catch (err) {
    console.error('Error en batch import:', err);
    return res.status(500).json({ ok: false, error: 'Error durante la importación masiva de proyectos.' });
  }
});

module.exports = router;
