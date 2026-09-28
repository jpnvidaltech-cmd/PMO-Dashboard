# Proyecto DashMCH Server (Cliente-Servidor)

Este repositorio contiene la evolución corporativa del sistema **PMO Manager DashMCH**, adaptado para una arquitectura cliente-servidor con autenticación, control de acceso basado en roles (RBAC), base de datos relacional PostgreSQL y despliegue en VPS mediante Docker.

## Estructura del Proyecto

```
Proyecto DashMCH-Server/
├── frontend/             # Interfaz web SPA (HTML, CSS, JS con cliente API)
│   ├── index.html
│   ├── css/
│   ├── js/
│   └── assets/
├── backend/              # API REST (Autenticación JWT, Rutas CRUD, Roles)
├── database/             # Scripts SQL PostgreSQL, modelos y migraciones
│   └── seed_proyectos.json
├── docker/               # Configuración Docker Compose y Nginx Reverse Proxy
├── implementation_plan.md# Plan maestro de arquitectura y despliegue
└── README.md
```

## Estado Actual
- **Fase 1 completada:** Clonación y aislamiento del proyecto original.
- **Próximos pasos:** 
  1. Definición del modelo relacional PostgreSQL y seed inicial.
  2. Implementación del backend API REST con soporte de roles (`admin`, `pmo`, `lector`).
  3. Integración de `js/api.js` y pantalla de Login en el frontend.
  4. Dockerización y despliegue en VPS.
