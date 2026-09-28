# Plan de Arquitectura y Escalabilidad: PMO Manager Server (VPS + PostgreSQL + Roles)

Este documento detalla la estrategia integral para **clonar y transformar el proyecto actual en una solución cliente-servidor corporativa** desplegada en un servidor VPS, con base de datos relacional PostgreSQL, autenticación de usuarios y control de acceso basado en roles (RBAC), **garantizando el aislamiento absoluto y sin modificar en nada la versión local actual**.

---

## 1. Estrategia de Aislamiento y Clonación

> [!IMPORTANT]
> **La versión local actual NO se modificará en lo más mínimo.** Continuará funcionando de forma autónoma, sin conexión a internet ni servidor, ejecutándose directamente desde el navegador (`file:///`) y guardando en `localStorage`.

### Flujo de Clonación
```
[ Versión Local Actual ] (Intacta, offline, monousuario, localStorage)
  │
  └── Clonado a nueva carpeta ──> [ Proyecto DashMCH-Server ]
                                     ├── frontend/ (adaptado con API Client y Login)
                                     ├── backend/  (API REST + Auth + Roles)
                                     ├── database/ (Scripts SQL PostgreSQL + Migraciones)
                                     └── docker/   (Docker Compose para despliegue en VPS)
```

---

## 2. Arquitectura Tecnológica del Proyecto Servidor

### A. Base de Datos (PostgreSQL)
Se propone PostgreSQL por su robustez, soporte de tipos JSONB (ideal para hitos y tickets sin perder flexibilidad) y rendimiento empresarial:

- **Tabla `usuarios`**:
  - `id` (UUID o serial)
  - `username` / `email` (únicos)
  - `password_hash` (cifrado con `bcrypt` con 12 rondas de sal)
  - `nombre_completo`
  - `rol` (`'admin'`, `'pmo'`, `'lector'`)
  - `activo` (booleano)
  - `created_at`, `updated_at`

- **Tabla `proyectos`**:
  - `id` (UUID o correlativo)
  - `codigo` (`REQ-01`, `REQ-02`, etc., con secuencia única)
  - `proyecto`, `expediente`, `tipo`, `area`, `fecha`, `fecha_limite`
  - `estado`, `prioridad`, `complejidad`, `solicitante`, `responsable`
  - `dependencias`, `riesgos`, `proximo_hito`, `proximo_paso`, `descripcion`
  - `hitos` (JSONB: `{ relevamiento: true, funcional: false, ... }`)
  - `tickets` (JSONB o array de texto: `["#4820", "GLPI-1045"]`)
  - `creado_por` (FK hacia `usuarios.id`)
  - `actualizado_por` (FK hacia `usuarios.id`)
  - `created_at`, `updated_at`

- **Tabla `auditoria_logs`**:
  - Registro de quién modificó qué iniciativa y cuándo (trazabilidad de cambios).

---

### B. Backend (API REST en Node.js/Express o Python/FastAPI)
Un servicio backend ligero, modular y de alto rendimiento:
- **Autenticación**:
  - Endpoint `POST /api/auth/login` (valida usuario y contraseña, emite JWT o cookie HttpOnly segura).
  - Middleware de autenticación (`requireAuth`) y autorización por rol (`requireRole(['admin', 'pmo'])`).
- **Endpoints de Proyectos**:
  - `GET /api/proyectos` (disponible para todos los usuarios autenticados).
  - `POST /api/proyectos` (creación de requerimientos, restringido a PMO y Admin).
  - `PUT /api/proyectos/:id` (actualización de campos e hitos, restringido a PMO y Admin).
  - `DELETE /api/proyectos/:id` (eliminación, restringido a Admin o PMO).
  - `PATCH /api/proyectos/:id/tickets` (agregar/quitar tickets de sistemas).
- **Endpoint de Administración**:
  - `GET/POST/PUT /api/admin/usuarios` (gestión de cuentas y reseteo de claves, solo Admin).

---

### C. Modelo de Roles y Permisos (RBAC)

| Funcionalidad | Administrador (`admin`) | Gestor PMO (`pmo`) | Lector / Directivo (`lector`) |
| :--- | :---: | :---: | :---: |
| **Ver Dashboard, Matriz PMO y Planner** | ✅ Total | ✅ Total | ✅ Solo Lectura |
| **Filtrar, Buscar y Ordenar** | ✅ Total | ✅ Total | ✅ Total |
| **Exportar a Excel / CSV** | ✅ Sí | ✅ Sí | ✅ Sí |
| **Crear y Editar Requerimientos** | ✅ Sí | ✅ Sí | ❌ Bloqueado |
| **Actualizar Hitos Kanban (Checklist)** | ✅ Sí | ✅ Sí | ❌ Bloqueado |
| **Vincular / Eliminar Tickets** | ✅ Sí | ✅ Sí | ❌ Bloqueado |
| **Eliminar Proyectos** | ✅ Sí | ⚠️ Opcional / Configurable | ❌ Bloqueado |
| **Importar JSON de Copilot** | ✅ Sí | ✅ Sí | ❌ Bloqueado |
| **Gestión de Usuarios y Contraseñas** | ✅ Sí | ❌ Bloqueado | ❌ Bloqueado |

---

### D. Frontend Adaptado (`Proyecto DashMCH-Server`)
El frontend conservará exactamente la misma estética ejecutiva actual (HTML, CSS y JS puro), pero con las siguientes adiciones:
1. **Módulo de Login**:
   - Pantalla de inicio de sesión sobria y corporativa con usuario y contraseña.
   - Perfil de usuario activo en la barra superior (nombre, rol y botón de *Cerrar Sesión*).
2. **Capa de Abstracción de Datos (`js/api.js`)**:
   - Reemplaza las lecturas y escrituras directas de `localStorage` por peticiones asíncronas a la API (`fetch`).
   - Mantiene la reactividad inmediata del frontend actual.
3. **Guardias de Interfaz según Rol**:
   - Si el usuario es `lector`, los botones `+ Nuevo Proyecto`, `✏️`, `🗑️`, `+ Ticket` y los checkboxes de hitos se ocultan o quedan deshabilitados en modo visualización.

---

## 3. Despliegue en VPS (Arquitectura Dockerizada)

Para que el despliegue y mantenimiento en el servidor VPS sea simple, seguro y portable, se utilizará **Docker & Docker Compose**:

```
                  INTERNET (Usuarios / Equipos)
                               │ (HTTPS - Puerto 443 / SSL Let's Encrypt)
                               ▼
┌───────────────── Servidor VPS (Linux Ubuntu) ──────────────────┐
│                                                                │
│  ┌──────────────── Contenedor Nginx (Reverse Proxy) ────────┐  │
│  │ - Sirve archivos estáticos del Frontend                  │  │
│  │ - Enruta peticiones /api/ hacia el Backend               │  │
│  │ - Gestiona certificados SSL automáticos                  │  │
│  └───────────────────────────────┬──────────────────────────┘  │
│                                  │ (Red interna Docker)        │
│                                  ▼                             │
│  ┌──────────────── Contenedor Backend API ──────────────────┐  │
│  │ - Node.js / Express o Python FastAPI                     │  │
│  │ - Validación JWT y Lógica de Negocio                     │  │
│  └───────────────────────────────┬──────────────────────────┘  │
│                                  │ (Red interna Docker)        │
│                                  ▼                             │
│  ┌──────────────── Contenedor PostgreSQL 16 ────────────────┐  │
│  │ - Base de datos relacional persistente                   │  │
│  │ - Volumen montado en disco para backups automáticos      │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────┘
```

### Ventajas de este despliegue en VPS:
1. **Un solo comando de inicio**: `docker compose up -d` levanta la base de datos, el backend y el frontend.
2. **Backups sencillos**: Copias de seguridad automáticas diarias de la base de datos PostgreSQL mediante un script cron (`pg_dump`).
3. **Seguridad**: La base de datos no se expone a internet; solo es accesible internamente por el backend.
4. **Dominio con HTTPS**: Certificado SSL gratuito y autirrenovable vía Let's Encrypt / Certbot.

---

## 4. Fases de Ejecución Recomendadas

```mermaid
graph TD
    A[Fase 1: Clonar y Aislar] --> B[Fase 2: Modelado PostgreSQL y Backend API]
    B --> C[Fase 3: Módulo de Login y Roles]
    C --> D[Fase 4: Adaptar Frontend Cliente API]
    D --> E[Fase 5: Empaquetado Docker y Pruebas Locales]
    E --> F[Fase 6: Despliegue en VPS con Dominio y SSL]
```

1. **Fase 1 (Clonado)**: Crear la carpeta gemela `Proyecto DashMCH-Server` y asegurar que la original no sufra ninguna alteración.
2. **Fase 2 (Base de Datos y Backend)**: Crear las tablas en PostgreSQL, migrar los datos actuales de `proyectos.json` como seed inicial, y programar los endpoints REST.
3. **Fase 3 (Autenticación y Roles)**: Desarrollar la lógica de hashing de contraseñas, emisión de tokens JWT y permisos por rol.
4. **Fase 4 (Frontend Server)**: Diseñar la pantalla de login, vincular `api.js` y aplicar los condicionales de interfaz según el rol.
5. **Fase 5 (Dockerización)**: Crear los Dockerfiles y el `docker-compose.yml` para probar el stack completo en local.
6. **Fase 6 (Despliegue VPS)**: Configuración en el servidor remoto, asignación de dominio, SSL con Nginx y puesta en marcha.

---

## 5. Preguntas y Decisiones para el Usuario

> [!NOTE]
> Cuando decidas avanzar con esta iniciativa, definiremos juntos:
> 1. **Tecnología preferida para el Backend**: ¿Prefieres **Node.js (JavaScript)** para mantener todo el stack en el mismo lenguaje del frontend, o **Python (FastAPI)**?
> 2. **Infraestructura del VPS**: ¿Cuentas ya con un VPS contratado (proveedor, sistema operativo Ubuntu/Debian), o requieres asesoramiento sobre requisitos mínimos (1 vCPU, 2GB RAM es más que suficiente)?
> 3. **Ubicación de la carpeta clonada**: ¿Creamos la carpeta clonada en tu OneDrive junto a la actual (ej: `Proyecto DashMCH-Server`), o en otro directorio de tu preferencia?
