# PMO Manager Server (DashMCH) - Solución Corporativa VPS + PostgreSQL + RBAC

Este repositorio contiene la versión corporativa cliente-servidor de **PMO Manager DashMCH**, evolucionada para trabajar con base de datos relacional PostgreSQL, autenticación mediante tokens JWT, control de acceso basado en roles (RBAC) y despliegue dockerizado en servidor VPS.

---

## 🏗️ Arquitectura de la Solución

```
                              INTERNET (Navegadores Clientes)
                                            │
                                            ▼
┌──────────────────────── Servidor VPS (Linux / Ubuntu) ────────────────────────┐
│                                                                               │
│  ┌──────────────── Contenedor Nginx (Reverse Proxy :80/:443) ──────────────┐  │
│  │ - Sirve la SPA Frontend estática optimizada                            │  │
│  │ - Redirecciona '/api/' transparentemente al Backend                    │  │
│  │ - Compresión gzip y encabezados de seguridad                           │  │
│  └────────────────────────────────────┬───────────────────────────────────┘  │
│                                       │ (Red interna Docker)                  │
│                                       ▼                                       │
│  ┌──────────────── Contenedor Backend API REST (:3000) ────────────────────┐  │
│  │ - Node.js + Express con arquitectura modular                            │  │
│  │ - Autenticación JWT y Middlewares RBAC (admin, pmo, lector)             │  │
│  │ - Inicialización automática y validación de esquema en arranque         │  │
│  └────────────────────────────────────┬───────────────────────────────────┘  │
│                                       │ (Red interna Docker)                  │
│                                       ▼                                       │
│  ┌──────────────── Contenedor PostgreSQL 16 (:5432) ───────────────────────┐  │
│  │ - Tablas relacionales: usuarios, proyectos, auditoria_logs              │  │
│  │ - Persistencia en volumen 'postgres_data'                              │  │
│  │ - Criptografía pgcrypto y hashing seguro bcrypt con sal                 │  │
│  └────────────────────────────────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────────────────────────────────┘
```

---

## 📁 Estructura del Repositorio

```
Proyecto DashMCH-Server/
├── frontend/                     # Interfaz web SPA ejecutiva
│   ├── index.html                # Estructura principal, modales y barra de usuario
│   ├── css/
│   │   └── styles.css            # Tokens de diseño, chips de roles, modales y alertas
│   └── js/
│       ├── api.js                # Cliente HTTP unificado con JWT y endpoints
│       ├── auth-ui.js            # Interfaz de Login, perfil y admin de usuarios
│       ├── storage.js            # Persistencia reactiva sincronizada con PostgreSQL
│       ├── dashboard.js          # Gráficos Chart.js e indicadores ejecutivos
│       ├── pmo.js                # Matriz PMO tabular, filtros y modal de proyecto
│       ├── planner.js            # Tablero Kanban y checklist de hitos interactivo
│       ├── import.js             # Módulo de importación desde Copilot Outlook
│       └── export.js             # Exportación formal a Excel (.xlsx) y backup JSON
├── backend/                      # API REST Corporativa en Node.js + Express
│   ├── Dockerfile                # Imagen ligera basada en node:20-alpine
│   ├── package.json              # Dependencias (express, cors, pg, bcryptjs, jsonwebtoken)
│   ├── .env.example              # Variables de entorno para el backend
│   └── src/
│       ├── index.js              # Servidor principal, CORS, healthcheck y reintentos
│       ├── config/db.js          # Pool de conexiones a PostgreSQL
│       ├── middleware/auth.js    # Verificación JWT, control RBAC y auditoría
│       ├── routes/auth.js        # /api/auth (Login, me, cambio de clave)
│       ├── routes/proyectos.js   # /api/proyectos (CRUD, hitos, tickets, batch-import)
│       ├── routes/admin.js       # /api/admin (Usuarios, reseteo de claves, auditoría)
│       └── services/seedService.js# Auto-migración y carga de 18 proyectos iniciales
├── database/                     # Capa de Datos PostgreSQL
│   ├── init.sql                  # DDL de tablas (usuarios, proyectos, auditoria_logs)
│   └── seed_proyectos.json       # Datos semilla iniciales de las 18 iniciativas
├── docker/                       # Infraestructura y Servidor Web
│   ├── nginx.conf                # Configuración de Nginx Reverse Proxy
│   └── docker-compose.yml        # Compose alternativo para despliegue desde carpeta docker/
├── docker-compose.yml            # Compose principal para orquestar los 3 servicios
├── .env.example                  # Plantilla de variables de entorno maestro
├── implementation_plan.md        # Plan maestro de arquitectura detallado
└── README.md
```

---

## 👥 Roles de Usuario y Matriz de Permisos (RBAC)

El sistema implementa control estricto de acceso por roles en backend y frontend:

| Funcionalidad | Administrador (`admin`) | Gestor PMO (`pmo`) | Lector Directivo (`lector`) |
| :--- | :---: | :---: | :---: |
| **Ver Dashboard, Matriz PMO y Planner** | ✅ Total | ✅ Total | ✅ Solo Lectura |
| **Búsquedas, Filtros y Paginación** | ✅ Total | ✅ Total | ✅ Total |
| **Exportar a Microsoft Excel (.xlsx)** | ✅ Sí | ✅ Sí | ✅ Sí |
| **Descargar Backup JSON** | ✅ Sí | ✅ Sí | ✅ Sí |
| **Crear y Editar Proyectos** | ✅ Sí | ✅ Sí | ❌ Bloqueado |
| **Actualizar Checklist de Hitos** | ✅ Sí | ✅ Sí | ❌ Bloqueado |
| **Vincular / Eliminar Tickets** | ✅ Sí | ✅ Sí | ❌ Bloqueado |
| **Eliminar Iniciativas** | ✅ Sí | ✅ Sí | ❌ Bloqueado |
| **Importar Iniciativas desde Copilot** | ✅ Sí | ✅ Sí | ❌ Bloqueado |
| **Restaurar Backup JSON** | ✅ Sí | ✅ Sí | ❌ Bloqueado |
| **Administrar Usuarios y Resetear Claves** | ✅ Sí | ❌ Bloqueado | ❌ Bloqueado |

---

## 🔑 Cuentas de Acceso Iniciales (Semilla)

Al iniciar el sistema por primera vez, se configuran automáticamente las siguientes credenciales seguras con hash `bcrypt`:

| Rol | Usuario | Contraseña | Descripción |
| :--- | :--- | :--- | :--- |
| **Administrador** | `admin` | `admin123` | Control total, gestión de usuarios y trazabilidad |
| **Gestor PMO** | `pmo` | `pmo123` | Gestión operativa, carga de proyectos e hitos |
| **Lector Directivo** | `lector` | `lector123` | Modo consulta, reportes y visualización |

*(En la pantalla de Login se incluyen chips de acceso rápido de prueba para agilizar las demostraciones).*

---

## 🚀 Puesta en Marcha Rápida con Docker Compose

### 1. Clonar o ingresar al directorio del proyecto:
```bash
cd "Proyecto DashMCH-Server"
```

### 2. Configurar variables de entorno:
```bash
cp .env.example .env
```
*(Puedes editar `.env` si deseas cambiar las contraseñas de la base de datos o el puerto HTTP).*

### 3. Levantar todos los servicios:
```bash
docker compose up -d --build
```

### 4. Acceder al sistema:
- **Frontend y Aplicación Completa:** [http://localhost](http://localhost) (o el puerto configurado en `HTTP_PORT`).
- **Verificación del Backend (Healthcheck):** [http://localhost/api/health](http://localhost/api/health).
- **Base de Datos PostgreSQL:** Puerto `5432` (`localhost:5432`).

---

## 📋 Endpoints de la API REST

### Autenticación (`/api/auth`)
- `POST /api/auth/login`: Valida credenciales y entrega token JWT.
- `GET /api/auth/me`: Retorna el perfil del usuario autenticado.
- `POST /api/auth/cambiar-password`: Permite cambiar la propia contraseña.

### Proyectos (`/api/proyectos`)
- `GET /api/proyectos`: Listado completo de proyectos (roles: `admin`, `pmo`, `lector`).
- `GET /api/proyectos/:id`: Detalle de un proyecto por ID.
- `POST /api/proyectos`: Crear requerimiento (roles: `admin`, `pmo`).
- `PUT /api/proyectos/:id`: Actualizar requerimiento (roles: `admin`, `pmo`).
- `PATCH /api/proyectos/:id/hitos`: Actualizar hitos Kanban (roles: `admin`, `pmo`).
- `PATCH /api/proyectos/:id/tickets`: Actualizar tickets vinculados (roles: `admin`, `pmo`).
- `DELETE /api/proyectos/:id`: Eliminar iniciativa (roles: `admin`, `pmo`).
- `POST /api/proyectos/batch-import`: Importación masiva sincrónica (roles: `admin`, `pmo`).

### Administración (`/api/admin`) - *Solo Rol Admin*
- `GET /api/admin/usuarios`: Listado de usuarios y estados de cuenta.
- `POST /api/admin/usuarios`: Alta de nuevo usuario y asignación de rol.
- `PUT /api/admin/usuarios/:id/estado`: Activar o desactivar cuenta.
- `PUT /api/admin/usuarios/:id/reset-password`: Restablecer clave de usuario.
- `GET /api/admin/auditoria`: Consulta de logs de auditoría y trazabilidad.

---

## 🌐 Despliegue en VPS de Producción

1. Instalar Docker y Docker Compose en el VPS (Ubuntu 22.04 / Debian 12):
   ```bash
   sudo apt update && sudo apt install -y docker.io docker-compose-plugin
   ```
2. Clonar el repositorio en `/var/www/dashmch-server`.
3. Ajustar `JWT_SECRET` y credenciales de base de datos en `.env`.
4. Ejecutar `docker compose up -d`.
5. Para configurar HTTPS seguro con Let's Encrypt y Certbot, vincular el dominio a la IP del VPS y utilizar el reverse proxy de Nginx.
