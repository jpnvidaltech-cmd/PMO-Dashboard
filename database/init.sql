-- ====================================================================
-- PMO Manager Server - Esquema de Base de Datos PostgreSQL
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Tabla de Usuarios
CREATE TABLE IF NOT EXISTS usuarios (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    nombre_completo VARCHAR(100) NOT NULL,
    rol VARCHAR(20) NOT NULL CHECK (rol IN ('admin', 'pmo', 'lector')),
    activo BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabla de Proyectos / Iniciativas
CREATE TABLE IF NOT EXISTS proyectos (
    id VARCHAR(50) PRIMARY KEY,
    codigo VARCHAR(20) UNIQUE NOT NULL,
    proyecto VARCHAR(255) NOT NULL,
    expediente VARCHAR(100),
    tipo VARCHAR(50) NOT NULL DEFAULT 'Desarrollo',
    area VARCHAR(50) NOT NULL DEFAULT 'Trabajo',
    fecha DATE,
    fecha_limite DATE,
    estado VARCHAR(100) NOT NULL DEFAULT 'Relevamiento',
    estado_manual BOOLEAN NOT NULL DEFAULT FALSE,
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
    creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    actualizado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Tabla de Auditoría y Trazabilidad de Cambios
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

-- Índices para búsquedas rápidas y rendimiento
CREATE INDEX IF NOT EXISTS idx_proyectos_codigo ON proyectos(codigo);
CREATE INDEX IF NOT EXISTS idx_proyectos_estado ON proyectos(estado);
CREATE INDEX IF NOT EXISTS idx_proyectos_area ON proyectos(area);
CREATE INDEX IF NOT EXISTS idx_proyectos_prioridad ON proyectos(prioridad);
CREATE INDEX IF NOT EXISTS idx_auditoria_entidad ON auditoria_logs(entidad, entidad_id);

-- 4. Usuarios Iniciales por Defecto
-- Claves: admin123, pmo123, lector123 (hasheadas con bcrypt vía gen_salt)
INSERT INTO usuarios (username, email, password_hash, nombre_completo, rol, activo)
VALUES 
('admin', 'admin@dashmch.local', crypt('admin123', gen_salt('bf', 10)), 'Administrador del Sistema', 'admin', true),
('pmo', 'pmo@dashmch.local', crypt('pmo123', gen_salt('bf', 10)), 'Gestor PMO', 'pmo', true),
('lector', 'lector@dashmch.local', crypt('lector123', gen_salt('bf', 10)), 'Usuario Directivo / Consulta', 'lector', true)
ON CONFLICT (username) DO NOTHING;
