// backend/src/services/seedService.js - Inicializador y cargador de semillas (seed)
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('../config/db');

async function inicializarBaseDeDatos() {
  console.log('Verificando inicialización de la base de datos...');

  try {
    // 1. Asegurar extensiones y tablas mínimas
    await db.query(`
      CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
      CREATE EXTENSION IF NOT EXISTS "pgcrypto";

      CREATE TABLE IF NOT EXISTS usuarios (
        id SERIAL PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        nombre_completo VARCHAR(100) NOT NULL,
        rol VARCHAR(20) NOT NULL CHECK (rol IN ('admin', 'pmo', 'lector')),
        activo BOOLEAN DEFAULT TRUE,
        es_superadmin BOOLEAN NOT NULL DEFAULT FALSE,
        ultima_actividad TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS proyectos (
        id VARCHAR(50) PRIMARY KEY,
        codigo VARCHAR(20) UNIQUE NOT NULL,
        proyecto VARCHAR(255) NOT NULL,
        expediente VARCHAR(100),
        tipo VARCHAR(50) NOT NULL DEFAULT 'Desarrollo',
        area VARCHAR(50) NOT NULL DEFAULT 'Trabajo',
        fecha DATE,
        fecha_limite DATE,
        estado VARCHAR(100) NOT NULL DEFAULT 'En Relevamiento y Análisis',
        prioridad VARCHAR(20) NOT NULL DEFAULT 'Media',
        complejidad VARCHAR(20) NOT NULL DEFAULT 'Media',
        solicitante VARCHAR(150),
        responsable VARCHAR(150),
        dependencias TEXT,
        proveedor_externo TEXT,
        riesgos TEXT,
        proximo_hito TEXT,
        proximo_paso TEXT,
        descripcion TEXT,
        hitos JSONB DEFAULT '{"relevamiento": false, "funcional": false, "desarrollo": false, "testeo": false, "produccion": false}'::jsonb,
        tickets JSONB DEFAULT '[]'::jsonb,
        gantt JSONB DEFAULT NULL,
        origen VARCHAR(20) NOT NULL DEFAULT 'manual',
        planner_id VARCHAR(100),
        creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
        actualizado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS auditoria_logs (
        id SERIAL PRIMARY KEY,
        usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
        username VARCHAR(50),
        accion VARCHAR(50) NOT NULL,
        entidad VARCHAR(50) NOT NULL,
        entidad_id VARCHAR(50),
        detalles JSONB,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS proveedor_externo TEXT;
      ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS gantt JSONB DEFAULT NULL;
      ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS origen VARCHAR(20) NOT NULL DEFAULT 'manual';
      ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS planner_id VARCHAR(100);
      ALTER TABLE proyectos ADD COLUMN IF NOT EXISTS estado_manual BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS es_superadmin BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS ultima_actividad TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
    `);

    // 2. Verificar usuarios por defecto
    const userCheck = await db.query('SELECT COUNT(*) FROM usuarios');
    if (parseInt(userCheck.rows[0].count, 10) === 0) {
      console.log('Creando usuarios iniciales por defecto...');
      const adminPass = await bcrypt.hash('admin123#!', 10);
      const pmoPass = await bcrypt.hash('pmo123#!', 10);
      const lectorPass = await bcrypt.hash('lector123#!', 10);

      await db.query(`
        INSERT INTO usuarios (username, email, password_hash, nombre_completo, rol, activo)
        VALUES 
          ('admin', 'admin@dashmch.local', $1, 'Administrador del Sistema', 'admin', true),
          ('pmo', 'pmo@dashmch.local', $2, 'Gestor PMO', 'pmo', true),
          ('lector', 'lector@dashmch.local', $3, 'Usuario Directivo / Consulta', 'lector', true)
      `, [adminPass, pmoPass, lectorPass]);
      console.log('✅ Usuarios iniciales creados exitosamente (admin, pmo, lector).');
    }

    // 2.1 Sincronizar cuenta de respaldo Superadmin desde variables de entorno (si está configurada)
    const superUser = (process.env.SUPERADMIN_USER || 'superadmin').trim().toLowerCase();
    const superPass = (process.env.SUPERADMIN_PASSWORD || '').trim();
    if (superPass) {
      const superEmail = (process.env.SUPERADMIN_EMAIL || `${superUser}@dashmch.local`).trim().toLowerCase();
      const superHash = await bcrypt.hash(superPass, 10);
      await db.query(`
        INSERT INTO usuarios (username, email, password_hash, nombre_completo, rol, activo, es_superadmin)
        VALUES ($1, $2, $3, 'Superadmin (Respaldo)', 'admin', true, true)
        ON CONFLICT (username) DO UPDATE SET
          password_hash = EXCLUDED.password_hash,
          rol = 'admin',
          activo = true,
          es_superadmin = true,
          updated_at = NOW()
      `, [superUser, superEmail, superHash]);
      console.log(`✅ Cuenta de respaldo Superadmin ('${superUser}') sincronizada desde variables de entorno.`);
    }

    // 3. Verificar proyectos iniciales
    const projCheck = await db.query('SELECT COUNT(*) FROM proyectos');
    if (parseInt(projCheck.rows[0].count, 10) === 0) {
      console.log('Cargando proyectos iniciales desde seed_proyectos.json...');
      
      const seedPaths = [
        path.join(__dirname, '../../../database/seed_proyectos.json'),
        path.join(__dirname, '../../database/seed_proyectos.json'),
        path.join(process.cwd(), 'database/seed_proyectos.json'),
      ];

      let seedData = null;
      for (const sp of seedPaths) {
        if (fs.existsSync(sp)) {
          seedData = JSON.parse(fs.readFileSync(sp, 'utf-8'));
          break;
        }
      }

      if (Array.isArray(seedData) && seedData.length > 0) {
        for (const p of seedData) {
          await db.query(`
            INSERT INTO proyectos (
              id, codigo, proyecto, expediente, tipo, area, fecha, fecha_limite,
              estado, prioridad, complejidad, solicitante, responsable, dependencias,
              riesgos, proximo_hito, proximo_paso, descripcion, hitos, tickets
            ) VALUES (
              $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20
            ) ON CONFLICT (id) DO NOTHING
          `, [
            p.id,
            p.codigo || 'REQ-00',
            p.proyecto,
            p.expediente || null,
            p.tipo || 'Desarrollo',
            p.area || 'Trabajo',
            p.fecha || null,
            p.fechaLimite || null,
            p.estado || 'En Relevamiento y Análisis',
            p.prioridad || 'Media',
            p.complejidad || 'Media',
            p.solicitante || null,
            p.responsable || null,
            p.dependencias || null,
            p.riesgos || null,
            p.proximoHito || null,
            p.proximoPaso || null,
            p.descripcion || null,
            JSON.stringify(p.hitos || { relevamiento: false, funcional: false, desarrollo: false, testeo: false, produccion: false }),
            JSON.stringify(p.tickets || [])
          ]);
        }
        console.log(`✅ ${seedData.length} proyectos iniciales cargados en la base de datos.`);
      }
    }

    console.log('✅ Base de datos PostgreSQL verificada y lista.');
  } catch (err) {
    console.error('Error durante la verificación o seed de base de datos:', err);
  }
}

module.exports = {
  inicializarBaseDeDatos,
};
