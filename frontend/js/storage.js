// js/storage.js - Gestión de persistencia local y sincronización de iniciativas

const STORAGE_KEY = "PMO_MANAGER_V2_DATA_REV10";
let proyectos = [];

// Proyectos cargados por defecto (18 iniciativas consolidadas con 7 estados canónicos)
const PROYECTOS_DEFAULT = [
  {
    "id": "proj-1",
    "proyecto": "Sistema Efectores / Monotributo Social",
    "tipo": "Desarrollo",
    "area": "Trabajo",
    "fecha": "2026-06-30",
    "estado": "En Relevamiento y Análisis",
    "prioridad": "Alta",
    "complejidad": "Alta",
    "solicitante": "Ariadna Paula Bonomi",
    "responsable": "Coordinación Demanda + Desarrollo",
    "dependencias": "ARCA, ANSES, SOMOSO",
    "riesgos": "Dependencias externas",
    "proximoHito": "Documento funcional",
    "proximoPaso": "Estimar esfuerzo y priorizar",
    "hitos": {
      "relevamiento": true,
      "funcional": true,
      "desarrollo": false,
      "testeo": false,
      "produccion": false
    },
    "codigo": "REQ-01"
  },
  {
    "id": "proj-2",
    "proyecto": "Programa Voucher / Formando Capital Humano",
    "tipo": "Desarrollo",
    "area": "Trabajo",
    "fecha": "2026-08-11",
    "estado": "En Relevamiento y Análisis",
    "prioridad": "Alta",
    "complejidad": "Muy Alta",
    "solicitante": "Jose Fabio Vantaggi / Christian Peralta",
    "responsable": "Juan Pablo Vidal / Laura Nicolas",
    "dependencias": "Portal Empleo, ARSAT",
    "riesgos": "Alto impacto funcional",
    "proximoHito": "MVP definido",
    "proximoPaso": "Consolidar backlog",
    "hitos": {
      "relevamiento": true,
      "funcional": false,
      "desarrollo": false,
      "testeo": false,
      "produccion": false
    },
    "codigo": "REQ-02"
  },
  {
    "id": "proj-3",
    "proyecto": "Formulario Admisión Instituciones PFCH",
    "tipo": "Desarrollo",
    "area": "Trabajo",
    "fecha": "2026-08-31",
    "estado": "Listo para Producción",
    "prioridad": "Media",
    "complejidad": "Baja",
    "solicitante": "Giselle Cotti",
    "responsable": "Área Funcional",
    "dependencias": "Accesos productivos",
    "riesgos": "Aprobación funcional",
    "proximoHito": "Producción",
    "proximoPaso": "Obtener conformidad",
    "hitos": {
      "relevamiento": true,
      "funcional": true,
      "desarrollo": true,
      "testeo": true,
      "produccion": false
    },
    "codigo": "REQ-03"
  },
  {
    "id": "proj-4",
    "proyecto": "Portal Empleo - Accesibilidad",
    "tipo": "Desarrollo",
    "area": "Empleo",
    "fecha": "2026-07-31",
    "estado": "Listo para Producción",
    "prioridad": "Alta",
    "complejidad": "Alta",
    "solicitante": "Ailen Nerea Victorino",
    "responsable": "Demanda + ARSAT",
    "dependencias": "Portal Empleo",
    "riesgos": "Recursos especializados",
    "proximoHito": "Auditoría",
    "proximoPaso": "Identificar brechas",
    "hitos": {
      "relevamiento": true,
      "funcional": true,
      "desarrollo": false,
      "testeo": false,
      "produccion": false
    },
    "codigo": "REQ-04"
  },
  {
    "id": "proj-5",
    "proyecto": "Rediseño Portal Empleo",
    "tipo": "Desarrollo",
    "area": "Empleo",
    "fecha": "2026-08-01",
    "estado": "En Desarrollo",
    "prioridad": "Alta",
    "complejidad": "Muy Alta",
    "solicitante": "Laura Victoria Nicolas",
    "responsable": "Laura Nicolas + ARSAT",
    "dependencias": "Dashboard y accesibilidad",
    "riesgos": "Capacidad desarrollo",
    "proximoHito": "Nueva versión",
    "proximoPaso": "Revisar backlog",
    "hitos": {
      "relevamiento": true,
      "funcional": true,
      "desarrollo": true,
      "testeo": false,
      "produccion": false
    },
    "codigo": "REQ-05"
  },
  {
    "id": "proj-6",
    "proyecto": "Integración Randstad",
    "tipo": "Desarrollo",
    "area": "Empleo",
    "fecha": "2026-08-15",
    "estado": "En Relevamiento y Análisis",
    "prioridad": "Alta",
    "complejidad": "Media",
    "solicitante": "Laura Victoria Nicolas",
    "responsable": "Equipo Portal Empleo",
    "dependencias": "APIs Randstad",
    "riesgos": "Dependencia proveedor",
    "proximoHito": "Diseño técnico",
    "proximoPaso": "Crear WI",
    "hitos": {
      "relevamiento": true,
      "funcional": false,
      "desarrollo": false,
      "testeo": false,
      "produccion": false
    },
    "codigo": "REQ-06"
  },
  {
    "id": "proj-7",
    "proyecto": "Integración QXM",
    "tipo": "Desarrollo",
    "area": "Empleo",
    "fecha": "2026-08-20",
    "estado": "En Relevamiento y Análisis",
    "prioridad": "Media",
    "complejidad": "Media",
    "solicitante": "Laura Victoria Nicolas",
    "responsable": "Equipo Portal Empleo",
    "dependencias": "Proveedor externo",
    "riesgos": "Alcance incompleto",
    "proximoHito": "Definir alcance",
    "proximoPaso": "Documentar requerimientos",
    "hitos": {
      "relevamiento": true,
      "funcional": false,
      "desarrollo": false,
      "testeo": false,
      "produccion": false
    },
    "codigo": "REQ-07"
  },
  {
    "id": "proj-8",
    "proyecto": "SITRARED - Extensión de Jornada",
    "tipo": "Desarrollo",
    "area": "Educación",
    "fecha": "2026-07-08",
    "estado": "En Relevamiento y Análisis",
    "prioridad": "Alta",
    "complejidad": "Muy Alta",
    "solicitante": "Hannah Groisman",
    "responsable": "Demanda Educación",
    "dependencias": "BNH y Mi Argentina",
    "riesgos": "Alto volumen funcional",
    "proximoHito": "Estimación aprobada",
    "proximoPaso": "Definir módulos",
    "hitos": {
      "relevamiento": true,
      "funcional": true,
      "desarrollo": false,
      "testeo": false,
      "produccion": false
    },
    "codigo": "REQ-08"
  },
  {
    "id": "proj-9",
    "proyecto": "SITRARED SSPU",
    "tipo": "Desarrollo",
    "area": "Educación",
    "fecha": "2026-08-12",
    "estado": "En Testing / Validación",
    "prioridad": "Media",
    "complejidad": "Media",
    "solicitante": "Raquel Litmanovich",
    "responsable": "Demanda Educación",
    "dependencias": "Consultora externa",
    "riesgos": "Dependencia contractual",
    "proximoHito": "Aprobación funcional",
    "proximoPaso": "Recibir estimaciones",
    "hitos": {
      "relevamiento": true,
      "funcional": true,
      "desarrollo": false,
      "testeo": false,
      "produccion": false
    },
    "codigo": "REQ-09"
  },
  {
    "id": "proj-10",
    "proyecto": "Plataforma Libros para Aprender",
    "tipo": "Desarrollo",
    "area": "Educación",
    "fecha": "2026-07-22",
    "estado": "En Desarrollo",
    "prioridad": "Media",
    "complejidad": "Media",
    "solicitante": "Octavio Tesone / Fernanda Baldi",
    "responsable": "Seguimiento Funcional",
    "dependencias": "EspinLabs",
    "riesgos": "Pendientes productivos",
    "proximoHito": "Validación integral",
    "proximoPaso": "Revisar pendientes",
    "hitos": {
      "relevamiento": true,
      "funcional": true,
      "desarrollo": true,
      "testeo": false,
      "produccion": false
    },
    "codigo": "REQ-10"
  },
  {
    "id": "proj-11",
    "proyecto": "Plataforma Red Curricular",
    "tipo": "Infraestructura",
    "area": "INET",
    "fecha": "2026-08-05",
    "estado": "En Relevamiento y Análisis",
    "prioridad": "Media",
    "complejidad": "Media",
    "solicitante": "Silvia Palavecino",
    "responsable": "Demanda + Infraestructura",
    "dependencias": "Infraestructura y seguridad",
    "riesgos": "Dependencias técnicas",
    "proximoHito": "Ambiente productivo",
    "proximoPaso": "Analizar arquitectura",
    "hitos": {
      "relevamiento": true,
      "funcional": false,
      "desarrollo": false,
      "produccion": false
    },
    "codigo": "REQ-11"
  },
  {
    "id": "proj-12",
    "proyecto": "Micrositio y VM Red Curricular",
    "tipo": "Infraestructura",
    "area": "INET",
    "fecha": "2026-08-10",
    "estado": "En Relevamiento y Análisis",
    "prioridad": "Media",
    "complejidad": "Baja",
    "solicitante": "Silvia Palavecino",
    "responsable": "Infraestructura",
    "dependencias": "DNS y hosting",
    "riesgos": "Provisión técnica",
    "proximoHito": "Infraestructura aprobada",
    "proximoPaso": "Revisar requerimientos",
    "hitos": {
      "relevamiento": true,
      "funcional": false,
      "desarrollo": false,
      "produccion": false
    },
    "codigo": "REQ-12"
  },
  {
    "id": "proj-13",
    "proyecto": "Requerimientos Priorizados Secretaría de Trabajo",
    "tipo": "Desarrollo",
    "area": "Trabajo",
    "fecha": "2026-08-25",
    "estado": "Backlog / Pendiente de Priorización",
    "prioridad": "Alta",
    "complejidad": "Alta",
    "solicitante": "Sebastian Scarano",
    "responsable": "Coordinación Demanda + Trabajo",
    "dependencias": "Áreas de Trabajo",
    "riesgos": "Priorización de negocio",
    "proximoHito": "Backlog priorizado",
    "proximoPaso": "Reunión de priorización de requerimientos",
    "hitos": {
      "relevamiento": true,
      "funcional": false,
      "desarrollo": false,
      "testeo": false,
      "produccion": false
    },
    "codigo": "REQ-13"
  },
  {
    "id": "proj-14",
    "proyecto": "Acompañar Primaria",
    "tipo": "Desarrollo",
    "area": "Educación",
    "fecha": "2026-09-10",
    "estado": "En Relevamiento y Análisis",
    "prioridad": "Alta",
    "complejidad": "Media",
    "solicitante": "Laura Melchiorre",
    "responsable": "Juampi / PMO",
    "dependencias": "DGCyE",
    "riesgos": "Plazos ajustados",
    "proximoHito": "Documento funcional",
    "proximoPaso": "Elaborar documento funcional para aprobación",
    "hitos": {
      "relevamiento": true,
      "funcional": false,
      "desarrollo": false,
      "testeo": false,
      "produccion": false
    },
    "codigo": "REQ-14"
  },
  {
    "id": "proj-15",
    "proyecto": "Sistema Gestión Escolar (SGE)",
    "tipo": "Contratación",
    "area": "Educación",
    "fecha": "2026-09-02",
    "estado": "En Proceso de Contratación / Licitación",
    "prioridad": "Media",
    "complejidad": "Alta",
    "solicitante": "Maria Cortelezzi",
    "responsable": "Dirección Sistemas",
    "dependencias": "Provincias y proveedor",
    "riesgos": "Presupuesto",
    "proximoHito": "Informe técnico",
    "proximoPaso": "Evaluar contratación",
    "hitos": {
      "relevamiento": true,
      "funcional": true,
      "desarrollo": false,
      "produccion": false
    },
    "codigo": "REQ-15"
  },
  {
    "id": "proj-16",
    "proyecto": "Campus Virtual E-Ducativa / SIFIECA",
    "tipo": "Contratación",
    "area": "Educación",
    "fecha": "2026-09-05",
    "estado": "En Proceso de Contratación / Licitación",
    "prioridad": "Media",
    "complejidad": "Alta",
    "solicitante": "Martin Muller",
    "responsable": "Dirección Sistemas Educación",
    "dependencias": "Proveedor",
    "riesgos": "Dependencia contractual",
    "proximoHito": "Dictamen técnico",
    "proximoPaso": "Emitir observaciones",
    "hitos": {
      "relevamiento": true,
      "funcional": true,
      "desarrollo": true,
      "produccion": false
    },
    "codigo": "REQ-16"
  },
  {
    "id": "proj-17",
    "proyecto": "Licitación Mantenimiento Aplicaciones Educación",
    "tipo": "Licitación",
    "area": "Educación",
    "fecha": "2026-09-08",
    "estado": "En Proceso de Contratación / Licitación",
    "prioridad": "Baja",
    "complejidad": "Muy Alta",
    "solicitante": "Lylenn Domingo",
    "responsable": "Dirección TIC Educación",
    "dependencias": "Compras y presupuesto",
    "riesgos": "Demoras administrativas",
    "proximoHito": "Adjudicación",
    "proximoPaso": "Revisar ET",
    "hitos": {
      "relevamiento": true,
      "funcional": true,
      "desarrollo": true,
      "produccion": false
    },
    "codigo": "REQ-17"
  },
  {
    "id": "proj-18",
    "proyecto": "Oficio Judicial Portal Empleo - Régimen de Accesos y Logs",
    "tipo": "Cumplimiento Normativo",
    "area": "Empleo",
    "fecha": "2026-09-10",
    "fechaLimite": "2026-09-24",
    "expediente": "EX-2026-85093998 / OJ-2026-85095078",
    "estado": "En Relevamiento y Análisis",
    "prioridad": "Alta",
    "complejidad": "Media",
    "solicitante": "Subsecretaría de Gestión Administrativa",
    "responsable": "Juan Pablo Vidal / Santiago Castro / Sebastian Retamar",
    "dependencias": "Portal Empleo, Gestión de Identidades, Seguridad de la Información, Desarrollo",
    "riesgos": "Incumplimiento de plazos judiciales o falta de información consolidada",
    "proximoHito": "Consolidación de información para respuesta al oficio judicial",
    "proximoPaso": "Relevar mecanismo de acceso, usuarios habilitados y disponibilidad de logs",
    "descripcion": "Requerimiento judicial asociado al expediente EX-2026-85093998 y oficio OJ-2026-85095078 para informar régimen de acceso al Portal Empleo, nómina de agentes habilitados y registros de acceso relacionados con beneficiarios solicitados por la justicia.",
    "hitos": {
      "relevamiento": true,
      "funcional": false,
      "desarrollo": false,
      "produccion": false
    },
    "codigo": "REQ-18"
  }
];

const MAPEO_ESTADOS_LEGACY = {
  "en relevamiento": "En Relevamiento y Análisis",
  "en análisis funcional": "En Relevamiento y Análisis",
  "en analisis funcional": "En Relevamiento y Análisis",
  "en definición funcional": "En Relevamiento y Análisis",
  "en definicion funcional": "En Relevamiento y Análisis",
  "pendiente de estimación": "Relevamiento",
  "pendiente de estimacion": "Relevamiento",
  "en análisis técnico": "Relevamiento",
  "en analisis tecnico": "Relevamiento",
  "pendiente de infraestructura": "Relevamiento",
  "en relevamiento y análisis": "Relevamiento",
  "en relevamiento y analisis": "Relevamiento",
  "relevamiento": "Relevamiento",
  "en desarrollo": "En Desarrollo",
  "en implementación": "En Desarrollo",
  "en implementacion": "En Desarrollo",
  "en validación funcional": "En Testing",
  "en validacion funcional": "En Testing",
  "en testing / validación": "En Testing",
  "en testing / validacion": "En Testing",
  "en testing": "En Testing",
  "homologación": "Homologación",
  "homologacion": "Homologación",
  "pre-producción": "Homologación",
  "pre-produccion": "Homologación",
  "en testing / pre-producción": "Homologación",
  "en testing / pre-produccion": "Homologación",
  "listo para producción": "Listo p/ Prod.",
  "listo para produccion": "Listo p/ Prod.",
  "listo p/ prod.": "Listo p/ Prod.",
  "listo p/ prod": "Listo p/ Prod.",
  "pendiente de implementación": "Listo p/ Prod.",
  "pendiente de implementacion": "Listo p/ Prod.",
  "en evaluación contractual": "En Licitación",
  "en evaluacion contractual": "En Licitación",
  "en proceso de contratación": "En Licitación",
  "en proceso de contratacion": "En Licitación",
  "en proceso de contratación / licitación": "En Licitación",
  "en proceso de contratacion / licitacion": "En Licitación",
  "licitación en curso": "En Licitación",
  "licitacion en curso": "En Licitación",
  "en licitación": "En Licitación",
  "en licitacion": "En Licitación",
  "backlog / pendiente de priorización": "Backlog",
  "backlog / pendiente de priorizacion": "Backlog",
  "backlog pendiente de priorización": "Backlog",
  "backlog pendiente de priorizacion": "Backlog",
  "backlog": "Backlog",
  "finalizado / entregado": "Entregado",
  "entregado": "Entregado",
  "respuesta formal enviada": "Entregado",
  "en producción": "En Producción",
  "en produccion": "En Producción",
  "en producción / finalizado": "En Producción",
  "en produccion / finalizado": "En Producción"
};

function normalizarEstado(estado) {
  if (!estado) return "Relevamiento";
  const clave = estado.toLowerCase().trim();
  return MAPEO_ESTADOS_LEGACY[clave] || estado;
}

let syncTimeout = null;

function guardar() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(proyectos));
  } catch (e) {
    console.error("Error al guardar en localStorage:", e);
  }

  // Sincronizar en segundo plano con el Backend si el usuario tiene rol admin o pmo
  if (typeof window.API !== "undefined" && window.API.isAuthenticated() && window.API.hasRole(['admin', 'pmo'])) {
    if (syncTimeout) clearTimeout(syncTimeout);
    syncTimeout = setTimeout(async () => {
      try {
        await window.API.Proyectos.batchImport(proyectos);
        console.log("☁️ Cambios sincronizados con el servidor PostgreSQL.");
      } catch (err) {
        console.warn("Aviso de sincronización remota:", err.message);
      }
    }, 400);
  }
}

async function cargarProyectos() {
  // 1. Intentar cargar desde la API del servidor PostgreSQL si el usuario está autenticado
  if (typeof window.API !== "undefined" && window.API.isAuthenticated()) {
    try {
      const datosRemotos = await window.API.Proyectos.getAll();
      if (Array.isArray(datosRemotos) && datosRemotos.length > 0) {
        proyectos = datosRemotos;
        asegurarCodigos();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(proyectos));
        return;
      }
    } catch (e) {
      console.warn("No fue posible cargar desde el servidor, usando caché local:", e.message);
    }
  }

  // 2. Caché local en localStorage
  const datosGuardados = localStorage.getItem(STORAGE_KEY);
  if (datosGuardados) {
    try {
      proyectos = JSON.parse(datosGuardados);
      if (Array.isArray(proyectos) && proyectos.length > 0) {
        asegurarCodigos();
        return;
      }
    } catch (e) {
      console.warn("Error al leer localStorage:", e);
    }
  }

  // 3. Fallback a proyectos por defecto
  proyectos = JSON.parse(JSON.stringify(PROYECTOS_DEFAULT));
  asegurarCodigos();
  guardar();
}

const cargar = cargarProyectos;

function asegurarCodigos() {
  proyectos.forEach((p, idx) => {
    if (!p.codigo) {
      p.codigo = obtenerCodigoId(p, idx);
    }
    if (p.estado) {
      p.estado = normalizarEstado(p.estado);
    } else {
      p.estado = "Relevamiento";
    }
  });
}

function obtenerCodigoId(p, index = 0) {
  if (p && p.codigo) return p.codigo;
  if (p && p.id) {
    const match = p.id.match(/\d+/);
    if (match) {
      const num = parseInt(match[0], 10);
      if (!isNaN(num) && num < 100000) {
        return "REQ-" + String(num).padStart(2, "0");
      }
    }
  }
  return "REQ-" + String(index + 1).padStart(2, "0");
}

function generarNuevoCodigo() {
  let maxNum = 0;
  proyectos.forEach(p => {
    const cod = p.codigo || (p.id ? p.id : "");
    const match = cod.match(/\d+/);
    if (match) {
      const n = parseInt(match[0], 10);
      if (!isNaN(n) && n < 100000 && n > maxNum) {
        maxNum = n;
      }
    }
  });
  return "REQ-" + String(maxNum + 1).padStart(2, "0");
}

function escapeHtml(val) {
  return String(val == null ? "" : val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function generarId() {
  return "proj-" + Date.now() + "-" + Math.random().toString(36).substr(2, 5);
}

function obtenerClaseEstado(estado) {
  const e = (estado || "").toLowerCase();
  if (e.includes("backlog")) return "badge-estado-backlog";
  if (e.includes("relevamiento") || e.includes("análisis") || e.includes("analisis")) return "badge-estado-relevamiento";
  if (e.includes("licitación") || e.includes("licitacion") || e.includes("contratación") || e.includes("contratacion")) return "badge-estado-licitacion";
  if (e.includes("desarrollo")) return "badge-estado-desarrollo";
  if (e.includes("testing") || e.includes("validación") || e.includes("validacion")) return "badge-estado-testing";
  if (e.includes("homologación") || e.includes("homologacion") || e.includes("pre-producción") || e.includes("pre-produccion")) return "badge-estado-homologacion";
  if (e.includes("listo p/ prod") || e.includes("listo para producción") || e.includes("listo para produccion")) return "badge-estado-listo-prod";
  if (e.includes("entregado") || e.includes("finalizado") || e.includes("respuesta formal")) return "badge-estado-entregado";
  if (e.includes("en producción") || e.includes("en produccion")) return "badge-estado-en-produccion";
  return "";
}

function obtenerIconoEstado(estado) {
  const e = (estado || "").toLowerCase();
  if (e.includes("backlog")) return "inbox";
  if (e.includes("relevamiento") || e.includes("análisis") || e.includes("analisis")) return "search";
  if (e.includes("licitación") || e.includes("licitacion") || e.includes("contratación") || e.includes("contratacion")) return "gavel";
  if (e.includes("desarrollo")) return "code";
  if (e.includes("testing") || e.includes("validación") || e.includes("validacion")) return "science";
  if (e.includes("homologación") || e.includes("homologacion") || e.includes("pre-producción") || e.includes("pre-produccion")) return "deployed_code";
  if (e.includes("listo p/ prod") || e.includes("listo para producción") || e.includes("listo para produccion")) return "rocket_launch";
  if (e.includes("entregado") || e.includes("finalizado") || e.includes("respuesta formal")) return "inventory_2";
  if (e.includes("en producción") || e.includes("en produccion")) return "check_circle";
  return "circle";
}

function renderBadgeEstado(estado) {
  const label = estado || "-";
  const cls = obtenerClaseEstado(label);
  const icon = obtenerIconoEstado(label);
  const safeLabel = String(label).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<span class="badge badge-estado ${cls}"><span class="material-symbols-outlined badge-estado-icon">${icon}</span><span>${safeLabel}</span></span>`;
}

const AREA_TONES_PALETTE = [
  "area-tone-blue",
  "area-tone-emerald",
  "area-tone-purple",
  "area-tone-indigo",
  "area-tone-amber",
  "area-tone-cyan",
  "area-tone-rose",
  "area-tone-teal"
];

/**
 * Retorna una clase CSS de color consistente para cada Secretaría, Ministerio o Área.
 * Combina reglas semánticas prioritarias con un hash determinístico para áreas nuevas.
 */
function obtenerClaseArea(area) {
  const raw = (area || "General").toString().trim();
  if (!raw) return "area-tone-slate";

  const norm = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (norm.includes("ministerio")) return "area-tone-gold";
  if (norm.includes("trabajo")) return "area-tone-blue";
  if (norm.includes("empleo")) return "area-tone-emerald";
  if (norm.includes("educacion") || norm.includes("inet")) return "area-tone-purple";
  if (norm.includes("auditoria") || norm.includes("legal") || norm.includes("judicial") || norm.includes("extern")) return "area-tone-rose";
  if (norm.includes("infraestructura") || norm.includes("tic") || norm.includes("sistemas") || norm.includes("seguridad")) return "area-tone-cyan";
  if (norm.includes("administracion") || norm.includes("gestion") || norm.includes("hacienda")) return "area-tone-amber";
  if (norm === "general") return "area-tone-slate";

  let hash = 0;
  for (let i = 0; i < norm.length; i++) {
    hash = ((hash << 5) - hash) + norm.charCodeAt(i);
    hash |= 0;
  }
  return AREA_TONES_PALETTE[Math.abs(hash) % AREA_TONES_PALETTE.length];
}
