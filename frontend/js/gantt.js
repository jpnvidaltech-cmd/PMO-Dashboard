// frontend/js/gantt.js - Parser temporal (.xlsx/.xls/.csv) y Visor Gantt Moderno

let ganttProyectoSeleccionadoId = null;
let ganttZoom = "day"; // "day" | "week"
let ganttEtapasColapsadas = {}; // { "1": true }
const GANTT_SPLIT_STORAGE_KEY = "DASHMCH_GANTT_SPLIT_WIDTH";
const GANTT_RESP_STORAGE_KEY = "DASHMCH_GANTT_RESP_WIDTH";
let ganttLeftPaneWidth = parseInt(localStorage.getItem(GANTT_SPLIT_STORAGE_KEY) || "460", 10);
if (isNaN(ganttLeftPaneWidth) || ganttLeftPaneWidth < 260) ganttLeftPaneWidth = 460;
let ganttRespWidth = parseInt(localStorage.getItem(GANTT_RESP_STORAGE_KEY) || "140", 10);
if (isNaN(ganttRespWidth) || ganttRespWidth < 80) ganttRespWidth = 140;

/**
 * Normaliza encabezados de planilla para soportar tildes, mayúsculas o variantes menores
 */
function normalizarClaveHeaderGantt(h) {
  return String(h || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normaliza un ID de tarea (ej: "3,2" -> "3.2", 1 -> "1")
 */
function normalizarIdGantt(val) {
  if (val === null || val === undefined) return "";
  let s = String(val).trim().replace(/,/g, ".");
  s = s.replace(/\.+$/, "");
  return s;
}

/**
 * Convierte fechas desde Date, serial numérico de Excel o Texto (DD/MM/YYYY, YYYY-MM-DD, DD-MM-YYYY) a YYYY-MM-DD
 */
function parsearFechaGantt(val) {
  if (val === null || val === undefined || val === "") return "";

  if (val instanceof Date && !isNaN(val.getTime())) {
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, "0");
    const d = String(val.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  // Serial numérico de Excel (ej: 46295)
  if (typeof val === "number" && isFinite(val) && val > 20000 && val < 90000) {
    const utcDays = Math.floor(val - 25569);
    const dt = new Date(utcDays * 86400 * 1000);
    if (!isNaN(dt.getTime())) {
      return dt.toISOString().split("T")[0];
    }
  }

  const txt = String(val).trim();
  if (!txt || txt.toLowerCase() === "none" || txt === "-") return "";

  // Si viene como número en texto (serial Excel)
  if (/^\d{5}(\.\d+)?$/.test(txt)) {
    return parsearFechaGantt(parseFloat(txt));
  }

  // ISO YYYY-MM-DD
  const isoMatch = txt.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, "0")}-${isoMatch[3].padStart(2, "0")}`;
  }

  // Latino DD/MM/YYYY o DD-MM-YYYY
  const latMatch = txt.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (latMatch) {
    let anio = latMatch[3];
    if (anio.length === 2) anio = "20" + anio;
    return `${anio}-${latMatch[2].padStart(2, "0")}-${latMatch[1].padStart(2, "0")}`;
  }

  // Último intento nativo
  const parsed = new Date(txt);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split("T")[0];
  }

  return "";
}

/**
 * Parsea referencias de días relativos (ej: "D1", "d4", "Día 3", "Dia 6", o entero 1..9999).
 * Evita colisionar con seriales de fecha Excel (20000..90000).
 */
function parsearDiaRelativoGantt(val) {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number" && Number.isFinite(val)) {
    const n = Math.round(val);
    return n >= 1 && n <= 9999 ? n : null;
  }
  const str = String(val).trim();
  const match = str.match(/^(?:d(?:[ií]a)?\s*)?(\d{1,4})$/i);
  if (match) {
    const n = parseInt(match[1], 10);
    return n >= 1 && n <= 9999 ? n : null;
  }
  return null;
}

function sumarDiasIso(iso, dias) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + dias);
  return dt.toISOString().split("T")[0];
}

function diferenciaDiasIso(isoA, isoB) {
  const [yA, mA, dA] = isoA.split("-").map(Number);
  const [yB, mB, dB] = isoB.split("-").map(Number);
  const tA = Date.UTC(yA, mA - 1, dA);
  const tB = Date.UTC(yB, mB - 1, dB);
  return Math.round((tB - tA) / 86400000);
}

function parsearAvanceGantt(val, estado) {
  if (val !== null && val !== undefined && String(val).trim() !== "") {
    const str = String(val).replace("%", "").replace(",", ".").trim();
    const num = parseFloat(str);
    if (!isNaN(num)) {
      if (num > 0 && num <= 1 && !String(val).includes("%")) {
        return Math.min(100, Math.max(0, Math.round(num * 100)));
      }
      return Math.min(100, Math.max(0, Math.round(num)));
    }
  }
  const est = (estado || "").toLowerCase();
  if (est.includes("complet")) return 100;
  return 0;
}

/**
 * Parsea la hoja de cálculo (.xlsx, .xls, .csv) en memoria usando SheetJS
 */
function parsearPlanillaGantt(arrayBuffer) {
  if (typeof XLSX === "undefined") {
    throw new Error("La librería XLSX no está cargada en el navegador.");
  }

  const workbook = XLSX.read(arrayBuffer, { type: "array", cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[firstSheetName];
  if (!sheet) throw new Error("No se encontró ninguna hoja en el archivo.");

  const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
  if (!rawRows || rawRows.length === 0) {
    throw new Error("El archivo está vacío.");
  }

  // Detectar la fila de encabezados (busca fila que contenga ID y Tareas)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(rawRows.length, 10); i++) {
    const normRow = rawRows[i].map(normalizarClaveHeaderGantt);
    if (normRow.includes("id") && normRow.some(c => c.includes("tarea") || c.includes("actividad"))) {
      headerRowIdx = i;
      break;
    }
  }

  const headers = rawRows[headerRowIdx].map(normalizarClaveHeaderGantt);
  const findCol = (preds) => headers.findIndex(h => preds.some(p => h === p || h.includes(p)));

  const colId = findCol(["id"]);
  const colTarea = findCol(["tareas y actividades", "tarea", "actividad", "nombre"]);
  const colResp = findCol(["responsable", "asignado"]);
  const colInicio = findCol(["inicio", "fecha inicio"]);
  const colDur = findCol(["duracion", "dias"]);
  const colFin = findCol(["fin", "fecha fin"]);
  const colAvance = findCol(["% avance", "avance", "progreso"]);
  const colEstado = findCol(["estado"]);

  if (colId === -1 || colTarea === -1) {
    throw new Error("No se detectaron las columnas obligatorias 'ID' y 'Tareas y Actividades del Proyecto'.");
  }

  const items = [];
  let hayFechasCalendario = false;
  let hayDiasRelativos = false;

  for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (!row || row.length === 0) continue;

    const idNorm = normalizarIdGantt(row[colId]);
    const tareaTxt = String(row[colTarea] || "").trim();

    // Ignorar filas vacías o separadoras entre etapas
    if (!idNorm || !tareaTxt) continue;

    const esEtapa = !idNorm.includes(".");
    const padreId = esEtapa ? null : idNorm.split(".")[0];
    const responsable = colResp !== -1 ? String(row[colResp] || "").trim() : "";

    let inicio = colInicio !== -1 ? parsearFechaGantt(row[colInicio]) : "";
    let fin = colFin !== -1 ? parsearFechaGantt(row[colFin]) : "";
    let inicioRel = (!inicio && colInicio !== -1) ? parsearDiaRelativoGantt(row[colInicio]) : null;
    let finRel = (!fin && colFin !== -1) ? parsearDiaRelativoGantt(row[colFin]) : null;

    if (inicio || fin) hayFechasCalendario = true;
    if (inicioRel !== null || finRel !== null) hayDiasRelativos = true;

    let duracion = colDur !== -1 ? parseInt(String(row[colDur] || "").replace(/\D/g, ""), 10) : NaN;
    if (isNaN(duracion)) duracion = null;

    // Inferencias ante datos parciales (fechas calendario)
    if (inicio && !fin && duracion && duracion > 0) {
      fin = sumarDiasIso(inicio, Math.max(0, duracion - 1));
    } else if (!inicio && fin && duracion && duracion > 0) {
      inicio = sumarDiasIso(fin, -(Math.max(0, duracion - 1)));
    } else if (inicio && fin && (duracion === null || duracion <= 0)) {
      duracion = Math.max(1, diferenciaDiasIso(inicio, fin) + 1);
    }

    // Inferencias ante datos parciales (días relativos: D1, D4, etc.)
    if (inicioRel !== null && finRel === null && duracion && duracion > 0) {
      finRel = inicioRel + Math.max(0, duracion - 1);
    } else if (inicioRel === null && finRel !== null && duracion && duracion > 0) {
      inicioRel = Math.max(1, finRel - Math.max(0, duracion - 1));
    } else if (inicioRel !== null && finRel !== null && (duracion === null || duracion <= 0)) {
      duracion = Math.max(1, finRel - inicioRel + 1);
    }

    const estadoRaw = colEstado !== -1 ? String(row[colEstado] || "").trim() : "";
    const avance = parsearAvanceGantt(colAvance !== -1 ? row[colAvance] : null, estadoRaw);
    const estado = estadoRaw || (avance >= 100 ? "Completada" : avance > 0 ? "En curso" : "Pendiente");

    items.push({
      id: idNorm,
      esEtapa,
      padreId,
      tarea: tareaTxt,
      responsable,
      inicio,
      inicioRel,
      duracion: duracion || (inicio && fin ? Math.max(1, diferenciaDiasIso(inicio, fin) + 1) : (inicioRel !== null && finRel !== null ? Math.max(1, finRel - inicioRel + 1) : null)),
      fin,
      finRel,
      avance,
      estado
    });
  }

  if (items.length === 0) {
    throw new Error("No se encontraron tareas válidas dentro de la planilla.");
  }

  const modo = !hayFechasCalendario && (hayDiasRelativos || items.some(it => it.duracion && it.duracion > 0))
    ? "relativo"
    : "calendario";

  // En modo relativo, si existen tareas con duración pero sin D_inicio/D_fin, secuenciarlas desde D1
  if (modo === "relativo") {
    let cursorRel = 1;
    items.forEach(it => {
      const tieneHijas = it.esEtapa && items.some(sub => !sub.esEtapa && sub.padreId === it.id);
      if (tieneHijas) return;
      if (it.inicioRel === null && it.finRel === null && it.duracion && it.duracion > 0) {
        it.inicioRel = cursorRel;
        it.finRel = cursorRel + it.duracion - 1;
        cursorRel = it.finRel + 1;
      } else if (it.finRel !== null) {
        cursorRel = Math.max(cursorRel, it.finRel + 1);
      }
    });
  }

  // Si una Etapa padre no tiene fechas/días, inferirlas desde sus subtareas
  recalcularEtapasPadreGantt(items, { forzarDesdeHijas: false });

  return {
    actualizadoAt: new Date().toISOString(),
    modo,
    editadoManualmente: false,
    items
  };
}

/**
 * Recalcula fechas/días, duración, % avance y estado de etapas padre desde sus subtareas
 */
function recalcularEtapasPadreGantt(items, { forzarDesdeHijas = true } = {}) {
  items.filter(it => it.esEtapa).forEach(etapa => {
    const hijas = items.filter(sub => !sub.esEtapa && sub.padreId === etapa.id);
    if (hijas.length === 0) return;

    const inicios = hijas.map(h => h.inicio).filter(Boolean).sort();
    const fines = hijas.map(h => h.fin).filter(Boolean).sort();
    if ((forzarDesdeHijas || !etapa.inicio) && inicios.length > 0) etapa.inicio = inicios[0];
    if ((forzarDesdeHijas || !etapa.fin) && fines.length > 0) etapa.fin = fines[fines.length - 1];

    const iniciosRel = hijas.map(h => h.inicioRel).filter(v => v !== null && v !== undefined);
    const finesRel = hijas.map(h => h.finRel).filter(v => v !== null && v !== undefined);
    if ((forzarDesdeHijas || etapa.inicioRel === null || etapa.inicioRel === undefined) && iniciosRel.length > 0) {
      etapa.inicioRel = Math.min(...iniciosRel);
    }
    if ((forzarDesdeHijas || etapa.finRel === null || etapa.finRel === undefined) && finesRel.length > 0) {
      etapa.finRel = Math.max(...finesRel);
    }

    if ((forzarDesdeHijas || !etapa.duracion) && etapa.inicio && etapa.fin) {
      etapa.duracion = Math.max(1, diferenciaDiasIso(etapa.inicio, etapa.fin) + 1);
    } else if ((forzarDesdeHijas || !etapa.duracion) && etapa.inicioRel !== null && etapa.inicioRel !== undefined && etapa.finRel !== null && etapa.finRel !== undefined) {
      etapa.duracion = Math.max(1, etapa.finRel - etapa.inicioRel + 1);
    }

    if (forzarDesdeHijas || (etapa.avance === 0 && hijas.some(h => h.avance > 0))) {
      const prom = Math.round(hijas.reduce((acc, h) => acc + (Number(h.avance) || 0), 0) / hijas.length);
      etapa.avance = prom;
      if (forzarDesdeHijas) {
        etapa.estado = prom >= 100 ? "Completada" : prom > 0 ? "En curso" : "Pendiente";
      }
    }
  });
}

function puedeEditarGanttActual() {
  return typeof window.API === "undefined" || !window.API.isAuthenticated() || window.API.hasRole(["admin", "pmo"]);
}

async function persistirGanttProyecto(proyecto, nuevoGantt) {
  if (typeof window.API !== "undefined" && window.API.isAuthenticated() && window.API.hasRole(["admin", "pmo"])) {
    await window.API.Proyectos.updateGantt(proyecto.id, nuevoGantt);
  }
  proyecto.gantt = nuevoGantt;
  if (typeof STORAGE_KEY !== "undefined") {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(proyectos));
  }
}

/**
 * Abre la vista Gantt enfocando un proyecto específico
 */
function abrirGanttProyecto(id) {
  const p = proyectos.find(item => item.id === id || item.codigo === id || item.proyecto === id);
  if (p) {
    ganttProyectoSeleccionadoId = p.id || p.codigo;
  }
  if (typeof mostrarVista === "function") {
    mostrarVista("gantt");
  }
}

function seleccionarProyectoGantt(id) {
  ganttProyectoSeleccionadoId = id;
  renderGantt();
}

function cambiarZoomGantt(zoom) {
  ganttZoom = zoom;
  renderGantt();
}

function toggleEtapaGantt(etapaId) {
  ganttEtapasColapsadas[etapaId] = !ganttEtapasColapsadas[etapaId];
  renderGantt();
}

/**
 * Maneja la carga temporal del archivo .xlsx / .xls / .csv en memoria
 */
async function manejarSubidaGantt(event) {
  if (typeof window.API !== "undefined" && !window.API.hasRole(["admin", "pmo"])) {
    alert("Acceso denegado: Su rol de solo lectura no tiene permisos para cargar Gantt.");
    event.target.value = "";
    return;
  }

  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;

  const proyecto = proyectos.find(p => (p.id || p.codigo) === ganttProyectoSeleccionadoId);
  if (!proyecto) {
    alert("Selecciona primero un proyecto al cual asociar el Gantt.");
    return;
  }

  try {
    const buffer = await file.arrayBuffer();
    const ganttData = parsearPlanillaGantt(buffer);
    ganttData.archivoOrigen = file.name; // Solo metadato informativo del nombre

    if (proyecto.gantt && proyecto.gantt.editadoManualmente) {
      const okReemplazar = confirm(
        `El Gantt actual de [${proyecto.codigo}] tiene modificaciones manuales realizadas desde el tablero.\n\n` +
        `Si continúas, se reemplazará por el contenido de "${file.name}". ¿Deseas continuar?`
      );
      if (!okReemplazar) return;
    }

    await persistirGanttProyecto(proyecto, ganttData);

    const cantEtapas = ganttData.items.filter(i => i.esEtapa).length;
    const cantSubs = ganttData.items.filter(i => !i.esEtapa).length;
    if (typeof mostrarToast === "function") {
      mostrarToast(`Gantt importado en [${proyecto.codigo}]: ${cantEtapas} etapas y ${cantSubs} subtareas.`, "success");
    }

    renderGantt();
    if (typeof actualizarFilasPMO === "function") actualizarFilasPMO();
  } catch (err) {
    alert("No se pudo procesar o guardar la planilla Gantt (se mantuvo el cronograma anterior): " + err.message);
  }
}

async function eliminarGanttProyectoActual() {
  if (typeof window.API !== "undefined" && !window.API.hasRole(["admin", "pmo"])) {
    alert("Acceso denegado: Su rol de solo lectura no tiene permisos para eliminar el Gantt.");
    return;
  }
  const proyecto = proyectos.find(p => (p.id || p.codigo) === ganttProyectoSeleccionadoId);
  if (!proyecto || !proyecto.gantt) return;

  if (!confirm(`¿Deseas quitar el cronograma Gantt de "${proyecto.proyecto}"?`)) return;

  try {
    proyecto.gantt = null;
    if (typeof window.API !== "undefined" && window.API.isAuthenticated() && window.API.hasRole(["admin", "pmo"])) {
      await window.API.Proyectos.updateGantt(proyecto.id, null);
    }
    if (typeof STORAGE_KEY !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(proyectos));
    }
    if (typeof mostrarToast === "function") {
      mostrarToast(`Gantt eliminado de [${proyecto.codigo}].`, "info");
    }
    renderGantt();
    if (typeof actualizarFilasPMO === "function") actualizarFilasPMO();
  } catch (err) {
    alert("Error al eliminar el Gantt: " + err.message);
  }
}

/**
 * Genera y descarga una planilla modelo .xlsx compatible
 */
function descargarPlantillaGantt() {
  if (typeof XLSX === "undefined") {
    alert("La librería XLSX no está disponible.");
    return;
  }
  const filas = [
    ["ID", "Tareas y Actividades del Proyecto", "Responsable", "Inicio", "Duración (días)", "Fin", "% Avance", "Estado"],
    ["1", "RELEVAMIENTO Y ANÁLISIS", "", "2026-10-01", 10, "2026-10-10", 1, "Completada"],
    ["1.1", "Reunión de inicio y alcance", "Equipo Funcional", "2026-10-01", 2, "2026-10-02", 1, "Completada"],
    ["1.2", "Análisis de impacto y definición técnica", "Equipo Técnico", "2026-10-03", 8, "2026-10-10", 1, "Completada"],
    ["", "", "", "", "", "", "", ""],
    ["2", "DESARROLLO E INTEGRACIÓN", "", "2026-10-11", 14, "2026-10-24", 0.4, "En curso"],
    ["2.1", "Desarrollo Backend y APIs", "Dev Backend", "2026-10-11", 8, "2026-10-18", 0.75, "En curso"],
    ["2.2", "Desarrollo Frontend e Integración", "Dev Frontend", "2026-10-17", 8, "2026-10-24", 0, "Pendiente"]
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(filas);
  ws["!cols"] = [{ wch: 8 }, { wch: 38 }, { wch: 22 }, { wch: 13 }, { wch: 15 }, { wch: 13 }, { wch: 10 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws, "Gantt");

  const filasRelativas = [
    ["GUÍA DE USO: Puedes cargar Inicio/Fin con fechas reales (YYYY-MM-DD o fecha Excel) O con días relativos (ej: D1, D4, Día 3, o 1..9999)."],
    ["Si solo completas 'Duración (días)' sin fechas ni D#, el tablero secuenciará las tareas automáticamente desde D1."],
    ["NOTA: Al importar el archivo, el sistema lee siempre la primera hoja del libro ('Gantt'). Copia este formato allí si deseas usar días relativos."],
    ["", "", "", "", "", "", "", ""],
    ["ID", "Tareas y Actividades del Proyecto", "Responsable", "Inicio", "Duración (días)", "Fin", "% Avance", "Estado"],
    ["1", "RELEVAMIENTO Y ANÁLISIS", "", "D1", 6, "D6", 1, "Completada"],
    ["1.1", "Reunión de inicio y alcance", "Equipo Funcional", "D1", 4, "D4", 1, "Completada"],
    ["1.2", "Análisis de impacto y definición técnica", "Equipo Técnico", "D3", 4, "D6", 1, "Completada"],
    ["", "", "", "", "", "", "", ""],
    ["2", "DESARROLLO E INTEGRACIÓN", "", "D7", 8, "D14", 0.35, "En curso"],
    ["2.1", "Desarrollo Backend y APIs", "Dev Backend", "D7", 5, "D11", 0.7, "En curso"],
    ["2.2", "Desarrollo Frontend e Integración", "Dev Frontend", "D10", 5, "D14", 0, "Pendiente"]
  ];
  const wsRel = XLSX.utils.aoa_to_sheet(filasRelativas);
  wsRel["!cols"] = [{ wch: 8 }, { wch: 38 }, { wch: 22 }, { wch: 13 }, { wch: 15 }, { wch: 13 }, { wch: 10 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, wsRel, "Ejemplo Días Relativos");

  XLSX.writeFile(wb, "GANTT_MODELO_PMO.xlsx");
}

function obtenerClaseEstadoGantt(estado, avance) {
  const e = (estado || "").toLowerCase();
  if (e.includes("complet") || avance >= 100) return "gantt-bar-done";
  if (e.includes("curso") || e.includes("progreso") || avance > 0) return "gantt-bar-progress";
  return "gantt-bar-pending";
}

function formatearFechaCortaGantt(iso) {
  if (!iso) return "-";
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

/**
 * Renderiza la vista completa del módulo Gantt
 */
function renderGantt() {
  const contenedor = document.getElementById("gantt");
  if (!contenedor) return;

  if (!Array.isArray(proyectos) || proyectos.length === 0) {
    contenedor.innerHTML = `<div class="card"><p class="text-muted">No hay iniciativas cargadas todavía.</p></div>`;
    return;
  }

  // Seleccionar por defecto el primer proyecto con Gantt o el primero de la lista
  if (!ganttProyectoSeleccionadoId || !proyectos.some(p => (p.id || p.codigo) === ganttProyectoSeleccionadoId)) {
    const conGantt = proyectos.find(p => p.gantt && Array.isArray(p.gantt.items) && p.gantt.items.length > 0);
    const elegido = conGantt || proyectos[0];
    ganttProyectoSeleccionadoId = elegido.id || elegido.codigo;
  }

  const proyecto = proyectos.find(p => (p.id || p.codigo) === ganttProyectoSeleccionadoId) || proyectos[0];
  const conGanttCount = proyectos.filter(p => p.gantt && Array.isArray(p.gantt.items) && p.gantt.items.length > 0).length;
  const ganttData = proyecto.gantt && Array.isArray(proyecto.gantt.items) ? proyecto.gantt : null;
  const puedeEditar = puedeEditarGanttActual();

  let cuerpoHtml = "";

  if (!ganttData || ganttData.items.length === 0) {
    cuerpoHtml = `
      <div class="gantt-empty-card">
        <span class="material-symbols-outlined gantt-empty-icon">view_timeline</span>
        <h3>Este proyecto aún no tiene un cronograma Gantt</h3>
        <p class="text-muted">
          Importa un archivo <strong>.xlsx</strong>, <strong>.xls</strong> o <strong>.csv</strong> con las columnas modelo (ID entero para Etapas, ID decimal para Subtareas) o crea etapas manualmente desde el tablero.
        </p>
        <div class="gantt-empty-actions">
          ${puedeEditar ? `
            <label class="btn btn-primary rbac-write" style="cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
              <span class="material-symbols-outlined">upload_file</span>
              <span>Subir Planilla Gantt</span>
              <input type="file" style="display:none;" accept=".xlsx,.xls,.csv" onchange="manejarSubidaGantt(event)">
            </label>
            <button type="button" class="btn btn-outline rbac-write" style="display:inline-flex; align-items:center; gap:6px;" onclick="abrirModalNuevaEtapaGantt()">
              <span class="material-symbols-outlined">add_task</span>
              <span>Crear Gantt Manual</span>
            </button>
          ` : ''}
          <button type="button" class="btn btn-outline" style="display:inline-flex; align-items:center; gap:6px;" onclick="descargarPlantillaGantt()">
            <span class="material-symbols-outlined">download</span>
            <span>Descargar Plantilla Modelo</span>
          </button>
        </div>
      </div>
    `;
  } else {
    cuerpoHtml = construirSplitViewGantt(ganttData);
  }

  contenedor.innerHTML = `
    <div class="pmo-wrapper">
      <!-- Header y Controles -->
      <div class="pmo-section-header">
        <div>
          <h2>Cronograma Gantt de Iniciativas (${conGanttCount} con Gantt)</h2>
          <p>Visualización jerárquica por etapas y subtareas importada desde Excel o editada directamente en el tablero.</p>
        </div>
        <div class="gantt-toolbar-actions">
          <button type="button" class="btn btn-outline" style="display:inline-flex; align-items:center; gap:6px;" onclick="descargarPlantillaGantt()" title="Descargar plantilla modelo .xlsx">
            <span class="material-symbols-outlined" style="font-size:17px;">download</span>
            <span>Plantilla</span>
          </button>

          ${ganttData ? `
            <button type="button" class="btn btn-outline" style="display:inline-flex; align-items:center; gap:6px;" onclick="exportarGanttExcelActual()" title="Exportar el Gantt actual con sus avances a Excel (.xlsx)">
              <span class="material-symbols-outlined" style="font-size:17px;">file_save</span>
              <span>Exportar Excel</span>
            </button>
          ` : ''}

          ${puedeEditar ? `
            <button type="button" class="btn btn-outline rbac-write" style="display:inline-flex; align-items:center; gap:6px;" onclick="abrirModalNuevaEtapaGantt()" title="Agregar una nueva etapa al Gantt">
              <span class="material-symbols-outlined" style="font-size:17px;">add</span>
              <span>Nueva Etapa</span>
            </button>

            <label class="btn btn-primary rbac-write" style="cursor:pointer; display:inline-flex; align-items:center; gap:6px;" title="Importar o reemplazar cronograma (.xlsx, .xls, .csv)">
              <span class="material-symbols-outlined" style="font-size:17px;">upload_file</span>
              <span>${ganttData ? 'Actualizar Gantt' : 'Subir Gantt'}</span>
              <input type="file" style="display:none;" accept=".xlsx,.xls,.csv" onchange="manejarSubidaGantt(event)">
            </label>
          ` : ''}

          ${ganttData && puedeEditar ? `
            <button type="button" class="btn btn-outline rbac-write" style="display:inline-flex; align-items:center; gap:6px; color:#dc2626;" onclick="eliminarGanttProyectoActual()" title="Quitar cronograma de este proyecto">
              <span class="material-symbols-outlined" style="font-size:17px;">delete</span>
              <span>Quitar</span>
            </button>
          ` : ''}
        </div>
      </div>

      <!-- Barra de Selección de Proyecto y Zoom -->
      <div class="gantt-control-bar">
        <div class="gantt-project-picker">
          <label for="ganttProyectoSelect" class="pmo-focus-label">Proyecto:</label>
          <select id="ganttProyectoSelect" onchange="seleccionarProyectoGantt(this.value)">
            ${proyectos.map(p => {
              const pKey = p.id || p.codigo;
              const tiene = p.gantt && Array.isArray(p.gantt.items) && p.gantt.items.length > 0;
              return `<option value="${String(pKey).replace(/"/g, '&quot;')}" ${pKey === ganttProyectoSeleccionadoId ? 'selected' : ''}>${tiene ? '📊 ' : ''}[${p.codigo || 'REQ'}] ${p.proyecto}</option>`;
            }).join('')}
          </select>
        </div>

        ${ganttData ? `
          <div class="gantt-zoom-group">
            <span class="pmo-focus-label">Escala:</span>
            <button type="button" class="btn-focus-pill ${ganttZoom === 'day' ? 'active' : ''}" onclick="cambiarZoomGantt('day')">Día</button>
            <button type="button" class="btn-focus-pill ${ganttZoom === 'week' ? 'active' : ''}" onclick="cambiarZoomGantt('week')">Semana</button>
          </div>
        ` : ''}
      </div>

      ${cuerpoHtml}
    </div>
  `;

  inicializarResizerGantt();
}

function inicializarResizerGantt() {
  const resizer = document.getElementById("ganttResizer");
  const respResizer = document.getElementById("ganttRespResizer");
  const leftPane = document.getElementById("ganttLeftPane");
  const splitContainer = document.getElementById("ganttSplitContainer");
  if (!resizer || !leftPane || !splitContainer) return;

  let modoArrastre = null; // "split" | "resp"
  let inicioX = 0;
  let anchoInicial = 0;

  const iniciarArrastre = (modo, clientX) => {
    modoArrastre = modo;
    inicioX = clientX;
    if (modo === "split") {
      anchoInicial = leftPane.getBoundingClientRect().width;
      resizer.classList.add("is-dragging");
    } else if (modo === "resp" && respResizer) {
      anchoInicial = ganttRespWidth;
      respResizer.classList.add("is-dragging");
    }
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  const moverArrastre = (clientX) => {
    if (!modoArrastre) return;
    if (modoArrastre === "split") {
      const totalAncho = splitContainer.getBoundingClientRect().width;
      const minAncho = Math.max(260, ganttRespWidth + 180);
      const maxAncho = Math.max(minAncho + 60, totalAncho - 240);
      const nuevoAncho = Math.min(maxAncho, Math.max(minAncho, Math.round(anchoInicial + (clientX - inicioX))));
      leftPane.style.width = `${nuevoAncho}px`;
      ganttLeftPaneWidth = nuevoAncho;
    } else if (modoArrastre === "resp") {
      const paneAncho = leftPane.getBoundingClientRect().width;
      const minResp = 80;
      const maxResp = Math.max(minResp + 40, paneAncho - 190);
      // Al mover a la izquierda, la columna Responsable crece
      const nuevoResp = Math.min(maxResp, Math.max(minResp, Math.round(anchoInicial - (clientX - inicioX))));
      leftPane.style.setProperty("--gantt-resp-width", `${nuevoResp}px`);
      ganttRespWidth = nuevoResp;
    }
  };

  const finalizarArrastre = () => {
    if (!modoArrastre) return;
    if (modoArrastre === "split") {
      resizer.classList.remove("is-dragging");
      localStorage.setItem(GANTT_SPLIT_STORAGE_KEY, String(ganttLeftPaneWidth));
    } else if (modoArrastre === "resp" && respResizer) {
      respResizer.classList.remove("is-dragging");
      localStorage.setItem(GANTT_RESP_STORAGE_KEY, String(ganttRespWidth));
    }
    modoArrastre = null;
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
  };

  resizer.addEventListener("mousedown", (e) => {
    e.preventDefault();
    iniciarArrastre("split", e.clientX);
  });
  resizer.addEventListener("touchstart", (e) => {
    if (e.touches && e.touches[0]) iniciarArrastre("split", e.touches[0].clientX);
  }, { passive: true });
  resizer.addEventListener("dblclick", () => {
    ganttLeftPaneWidth = 460;
    leftPane.style.width = "460px";
    localStorage.setItem(GANTT_SPLIT_STORAGE_KEY, "460");
  });

  if (respResizer) {
    respResizer.addEventListener("mousedown", (e) => {
      e.preventDefault();
      iniciarArrastre("resp", e.clientX);
    });
    respResizer.addEventListener("touchstart", (e) => {
      if (e.touches && e.touches[0]) iniciarArrastre("resp", e.touches[0].clientX);
    }, { passive: true });
    respResizer.addEventListener("dblclick", () => {
      ganttRespWidth = 140;
      leftPane.style.setProperty("--gantt-resp-width", "140px");
      localStorage.setItem(GANTT_RESP_STORAGE_KEY, "140");
    });
  }

  window.addEventListener("mousemove", (e) => moverArrastre(e.clientX));
  window.addEventListener("touchmove", (e) => {
    if (e.touches && e.touches[0]) moverArrastre(e.touches[0].clientX);
  }, { passive: true });
  window.addEventListener("mouseup", finalizarArrastre);
  window.addEventListener("touchend", finalizarArrastre);
}

function construirSplitViewGantt(ganttData) {
  const items = ganttData.items || [];
  const esModoRelativo = ganttData.modo === "relativo" || (
    items.length > 0 &&
    items.every(i => !i.inicio && !i.fin) &&
    items.some(i => (i.inicioRel !== null && i.inicioRel !== undefined) || (i.finRel !== null && i.finRel !== undefined))
  );

  const pxPorDia = ganttZoom === "week" ? 16 : 32;
  const hoyIso = new Date().toISOString().split("T")[0];

  let minFecha = "";
  let minRel = 1;
  let totalDias = 7;
  let diasArray = [];
  let hoyOffset = -1;
  let mostrarLineaHoy = false;

  if (esModoRelativo) {
    const iniciosRel = items.map(i => i.inicioRel).filter(v => v !== null && v !== undefined);
    const finesRel = items.map(i => i.finRel ?? i.inicioRel).filter(v => v !== null && v !== undefined);
    minRel = iniciosRel.length > 0 ? Math.min(1, ...iniciosRel) : 1;
    const maxRel = finesRel.length > 0 ? Math.max(...finesRel) + 2 : 15;
    totalDias = Math.max(7, maxRel - minRel + 1);

    for (let i = 0; i < totalDias; i++) {
      diasArray.push({ diaRel: minRel + i, esFinde: false, idx: i });
    }
  } else {
    const fechasInicio = items.map(i => i.inicio).filter(Boolean).sort();
    const fechasFin = items.map(i => i.fin || i.inicio).filter(Boolean).sort();

    minFecha = fechasInicio.length > 0 ? sumarDiasIso(fechasInicio[0], -2) : sumarDiasIso(hoyIso, -5);
    const maxFecha = fechasFin.length > 0 ? sumarDiasIso(fechasFin[fechasFin.length - 1], 3) : sumarDiasIso(hoyIso, 15);
    totalDias = Math.max(7, diferenciaDiasIso(minFecha, maxFecha) + 1);

    for (let i = 0; i < totalDias; i++) {
      const iso = sumarDiasIso(minFecha, i);
      const [y, m, d] = iso.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      const dow = dt.getUTCDay();
      diasArray.push({ iso, dia: d, mes: m, esFinde: dow === 0 || dow === 6, esLunes: dow === 1, idx: i });
    }

    hoyOffset = diferenciaDiasIso(minFecha, hoyIso);
    mostrarLineaHoy = hoyOffset >= 0 && hoyOffset < totalDias;
  }

  const timelineWidth = totalDias * pxPorDia;

  // Filtrar subtareas ocultas si la etapa padre está colapsada
  const itemsVisibles = items.filter(it => it.esEtapa || !ganttEtapasColapsadas[it.padreId]);

  const headerTimelineHtml = diasArray.map(d => {
    if (esModoRelativo) {
      const etiqueta = ganttZoom === "week"
        ? (d.idx % 7 === 0 ? `S${Math.floor(d.idx / 7) + 1}` : "")
        : `D${d.diaRel}`;
      return `<div class="gantt-day-cell" style="width:${pxPorDia}px;"><span>${etiqueta}</span></div>`;
    }
    const etiqueta = ganttZoom === "week"
      ? (d.esLunes || d.idx === 0 ? `${String(d.dia).padStart(2, "0")}/${String(d.mes).padStart(2, "0")}` : "")
      : `${String(d.dia).padStart(2, "0")}`;
    const subMes = ganttZoom === "day" && (d.dia === 1 || d.idx === 0)
      ? `<span class="gantt-month-tag">${String(d.mes).padStart(2, "0")}</span>`
      : "";
    return `<div class="gantt-day-cell ${d.esFinde ? 'is-weekend' : ''}" style="width:${pxPorDia}px;">${subMes}<span>${etiqueta}</span></div>`;
  }).join("");

  const puedeEditar = puedeEditarGanttActual();
  const filasIzqHtml = itemsVisibles.map(it => {
    const colapsada = Boolean(ganttEtapasColapsadas[it.id]);
    const safeTarea = String(it.tarea || "").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const safeResp = String(it.responsable || "-").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return `
      <div class="gantt-tree-row ${it.esEtapa ? 'is-stage' : 'is-subtask'}" ${puedeEditar ? `ondblclick="abrirModalEditarItemGantt('${it.id}')"` : ''}>
        <div class="gantt-tree-name" title="${safeTarea}">
          ${it.esEtapa ? `
            <button type="button" class="gantt-collapse-btn" onclick="toggleEtapaGantt('${it.id}')" title="${colapsada ? 'Expandir etapa' : 'Colapsar etapa'}">
              <span class="material-symbols-outlined">${colapsada ? 'chevron_right' : 'expand_more'}</span>
            </button>
          ` : `<span class="gantt-sub-indent"></span>`}
          <span class="badge-mono-code" style="font-size:10px;">${it.id}</span>
          <span class="gantt-task-label">${safeTarea}</span>
          ${puedeEditar ? `
            <span class="gantt-row-actions">
              ${it.esEtapa ? `
                <button type="button" class="gantt-row-action-btn" onclick="abrirModalNuevaSubtareaGantt('${it.id}')" title="Agregar subtarea a la etapa ${it.id}">
                  <span class="material-symbols-outlined">add</span>
                </button>
              ` : ''}
              <button type="button" class="gantt-row-action-btn" onclick="abrirModalEditarItemGantt('${it.id}')" title="Editar avance, fechas o responsable">
                <span class="material-symbols-outlined">edit</span>
              </button>
            </span>
          ` : ''}
        </div>
        <div class="gantt-tree-resp" title="${safeResp}">${safeResp}</div>
        <div class="gantt-tree-pct">${it.avance}%</div>
      </div>
    `;
  }).join("");

  const filasDerHtml = itemsVisibles.map(it => {
    const estadoCls = obtenerClaseEstadoGantt(it.estado, it.avance);
    let barraHtml = `<span class="gantt-no-dates-pill">Sin fechas definidas</span>`;

    if (esModoRelativo) {
      const inicioRel = it.inicioRel ?? it.finRel;
      const finRel = it.finRel ?? it.inicioRel;
      const safeTooltip = `${it.id} - ${it.tarea}\nResponsable: ${it.responsable || 'Sin asignar'}\nPlazo: ${inicioRel !== null && inicioRel !== undefined ? `D${inicioRel} → D${finRel}` : 'Sin definir'} (${it.duracion || '-'}d)\nAvance: ${it.avance}% (${it.estado})`;

      if (inicioRel !== null && inicioRel !== undefined && finRel !== null && finRel !== undefined) {
        const startDiff = Math.max(0, inicioRel - minRel);
        const durDias = Math.max(1, finRel - inicioRel + 1);
        const leftPx = startDiff * pxPorDia;
        const widthPx = Math.max(pxPorDia * 0.75, durDias * pxPorDia - 4);

        if (it.esEtapa) {
          barraHtml = `
            <div class="gantt-stage-bar" style="left:${leftPx}px; width:${widthPx}px;" title="${safeTooltip.replace(/"/g, '&quot;')}">
              <div class="gantt-stage-bar-fill" style="width:${it.avance}%;"></div>
            </div>
          `;
        } else {
          barraHtml = `
            <div class="gantt-task-bar ${estadoCls}" style="left:${leftPx}px; width:${widthPx}px;" title="${safeTooltip.replace(/"/g, '&quot;')}">
              <div class="gantt-task-bar-fill" style="width:${it.avance}%;"></div>
              <span class="gantt-bar-text">${it.avance}%</span>
            </div>
          `;
        }
      }
    } else {
      const inicioVal = it.inicio || it.fin;
      const finVal = it.fin || it.inicio;
      const safeTooltip = `${it.id} - ${it.tarea}\nResponsable: ${it.responsable || 'Sin asignar'}\nFechas: ${formatearFechaCortaGantt(inicioVal)} → ${formatearFechaCortaGantt(finVal)} (${it.duracion || '-'}d)\nAvance: ${it.avance}% (${it.estado})`;

      if (inicioVal && finVal) {
        const startDiff = Math.max(0, diferenciaDiasIso(minFecha, inicioVal));
        const durDias = Math.max(1, diferenciaDiasIso(inicioVal, finVal) + 1);
        const leftPx = startDiff * pxPorDia;
        const widthPx = Math.max(pxPorDia * 0.75, durDias * pxPorDia - 4);

        if (it.esEtapa) {
          barraHtml = `
            <div class="gantt-stage-bar" style="left:${leftPx}px; width:${widthPx}px;" title="${safeTooltip.replace(/"/g, '&quot;')}">
              <div class="gantt-stage-bar-fill" style="width:${it.avance}%;"></div>
            </div>
          `;
        } else {
          barraHtml = `
            <div class="gantt-task-bar ${estadoCls}" style="left:${leftPx}px; width:${widthPx}px;" title="${safeTooltip.replace(/"/g, '&quot;')}">
              <div class="gantt-task-bar-fill" style="width:${it.avance}%;"></div>
              <span class="gantt-bar-text">${it.avance}%</span>
            </div>
          `;
        }
      }
    }

    return `
      <div class="gantt-timeline-row ${it.esEtapa ? 'is-stage' : 'is-subtask'}">
        ${barraHtml}
      </div>
    `;
  }).join("");

  const gridBgHtml = diasArray.map(d =>
    `<div class="gantt-grid-col ${d.esFinde ? 'is-weekend' : ''}" style="width:${pxPorDia}px;"></div>`
  ).join("");

  return `
    <div class="gantt-board-card">
      <div class="gantt-split-container" id="ganttSplitContainer">
        <!-- Panel Izquierdo: Árbol de Tareas -->
        <div class="gantt-left-pane" id="ganttLeftPane" style="width:${ganttLeftPaneWidth}px; --gantt-resp-width:${ganttRespWidth}px;">
          <div class="gantt-col-resizer" id="ganttRespResizer" title="Arrastra para ajustar el ancho de Responsable (doble clic para restablecer)"></div>
          <div class="gantt-left-header">
            <span>ID / Etapa y Subtarea</span>
            <span>Responsable</span>
            <span style="text-align:right;">%</span>
          </div>
          <div class="gantt-left-body">
            ${filasIzqHtml}
          </div>
        </div>

        <!-- Divisor Redimensionable -->
        <div class="gantt-resizer" id="ganttResizer" title="Arrastra hacia izquierda o derecha para ajustar el ancho (doble clic para restablecer)"></div>

        <!-- Panel Derecho: Timeline -->
        <div class="gantt-right-pane">
          <div class="gantt-timeline-inner" style="width:${timelineWidth}px;">
            <div class="gantt-timeline-header">
              ${headerTimelineHtml}
            </div>
            <div class="gantt-timeline-body">
              <div class="gantt-grid-backdrop">
                ${gridBgHtml}
                ${mostrarLineaHoy ? `<div class="gantt-today-line" style="left:${hoyOffset * pxPorDia + pxPorDia / 2}px;" title="Hoy (${hoyIso})"></div>` : ''}
              </div>
              <div class="gantt-bars-layer">
                ${filasDerHtml}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Leyenda -->
      <div class="gantt-legend-bar">
        <div class="gantt-legend-items">
          <span class="gantt-legend-item"><span class="gantt-legend-dot is-done"></span> Completada</span>
          <span class="gantt-legend-item"><span class="gantt-legend-dot is-progress"></span> En curso</span>
          <span class="gantt-legend-item"><span class="gantt-legend-dot is-pending"></span> Pendiente</span>
          ${esModoRelativo ? '' : '<span class="gantt-legend-item"><span class="gantt-legend-today"></span> Hoy</span>'}
        </div>
        <span class="text-muted" style="font-size:11.5px;">
          ${esModoRelativo ? 'Escala: Días relativos • ' : ''}${ganttData.editadoManualmente ? 'Editado en tablero • ' : ''}${ganttData.archivoOrigen ? `Origen: ${ganttData.archivoOrigen} • ` : ''}${items.length} ítems cargados
        </span>
      </div>
    </div>
  `;
}

// ------------------------------------------------------------
// Edición, Alta, Eliminación y Exportación a Excel del Gantt
// ------------------------------------------------------------
function obtenerProyectoGanttActual() {
  return proyectos.find(p => (p.id || p.codigo) === ganttProyectoSeleccionadoId) || null;
}

function esGanttModoRelativo(ganttData) {
  if (!ganttData) return false;
  if (ganttData.modo === "relativo") return true;
  const items = ganttData.items || [];
  return items.length > 0 &&
    items.every(i => !i.inicio && !i.fin) &&
    items.some(i => (i.inicioRel !== null && i.inicioRel !== undefined) || (i.finRel !== null && i.finRel !== undefined));
}

function configurarInputsFechaModalGantt(esRelativo) {
  const inpIni = document.getElementById("ganttItemInicio");
  const inpFin = document.getElementById("ganttItemFin");
  const lblIni = document.getElementById("ganttItemInicioLabel");
  const lblFin = document.getElementById("ganttItemFinLabel");
  if (!inpIni || !inpFin) return;

  if (esRelativo) {
    inpIni.type = "text";
    inpFin.type = "text";
    inpIni.placeholder = "Ej: D1";
    inpFin.placeholder = "Ej: D5";
    if (lblIni) lblIni.textContent = "Inicio (D#)";
    if (lblFin) lblFin.textContent = "Fin (D#)";
  } else {
    inpIni.type = "date";
    inpFin.type = "date";
    inpIni.placeholder = "";
    inpFin.placeholder = "";
    if (lblIni) lblIni.textContent = "Inicio";
    if (lblFin) lblFin.textContent = "Fin";
  }
}

function abrirModalNuevaEtapaGantt() {
  if (!puedeEditarGanttActual()) return;
  const proyecto = obtenerProyectoGanttActual();
  if (!proyecto) return;

  const ganttData = proyecto.gantt && Array.isArray(proyecto.gantt.items) ? proyecto.gantt : null;
  const esRelativo = esGanttModoRelativo(ganttData);
  const etapas = ganttData ? ganttData.items.filter(i => i.esEtapa) : [];
  const maxNum = etapas.reduce((acc, e) => Math.max(acc, parseInt(e.id, 10) || 0), 0);
  const nextId = String(maxNum + 1);

  document.getElementById("ganttItemEditId").value = "";
  document.getElementById("ganttItemPadreId").value = "";
  document.getElementById("ganttItemEsEtapa").value = "1";
  document.getElementById("modalGanttItemTitulo").textContent = "Nueva Etapa del Gantt";
  document.getElementById("modalGanttItemSubtitulo").textContent = `Proyecto: ${proyecto.codigo || ''} ${proyecto.proyecto}`;
  document.getElementById("ganttItemIdBadge").textContent = nextId;
  document.getElementById("ganttItemTipoLabel").textContent = "Etapa Principal";
  document.getElementById("ganttItemTarea").value = "";
  document.getElementById("ganttItemResponsable").value = "";

  configurarInputsFechaModalGantt(esRelativo);
  document.getElementById("ganttItemInicio").value = "";
  document.getElementById("ganttItemFin").value = "";
  document.getElementById("ganttItemDuracion").value = "";
  document.getElementById("ganttItemAvance").value = 0;
  document.getElementById("ganttItemEstado").value = "Pendiente";
  document.getElementById("btnEliminarGanttItem").style.display = "none";

  document.getElementById("modalGanttItem").classList.add("activo");
}

function abrirModalNuevaSubtareaGantt(padreId) {
  if (!puedeEditarGanttActual()) return;
  const proyecto = obtenerProyectoGanttActual();
  if (!proyecto || !proyecto.gantt) return;

  const ganttData = proyecto.gantt;
  const esRelativo = esGanttModoRelativo(ganttData);
  const hijas = ganttData.items.filter(i => !i.esEtapa && i.padreId === padreId);
  const maxSub = hijas.reduce((acc, h) => {
    const parts = String(h.id).split(".");
    return Math.max(acc, parseInt(parts[1] || "0", 10) || 0);
  }, 0);
  const nextId = `${padreId}.${maxSub + 1}`;

  document.getElementById("ganttItemEditId").value = "";
  document.getElementById("ganttItemPadreId").value = padreId;
  document.getElementById("ganttItemEsEtapa").value = "0";
  document.getElementById("modalGanttItemTitulo").textContent = "Nueva Subtarea";
  document.getElementById("modalGanttItemSubtitulo").textContent = `Dentro de Etapa ${padreId}`;
  document.getElementById("ganttItemIdBadge").textContent = nextId;
  document.getElementById("ganttItemTipoLabel").textContent = "Subtarea";
  document.getElementById("ganttItemTarea").value = "";
  document.getElementById("ganttItemResponsable").value = "";

  configurarInputsFechaModalGantt(esRelativo);
  document.getElementById("ganttItemInicio").value = "";
  document.getElementById("ganttItemFin").value = "";
  document.getElementById("ganttItemDuracion").value = "";
  document.getElementById("ganttItemAvance").value = 0;
  document.getElementById("ganttItemEstado").value = "Pendiente";
  document.getElementById("btnEliminarGanttItem").style.display = "none";

  document.getElementById("modalGanttItem").classList.add("activo");
}

function abrirModalEditarItemGantt(itemId) {
  if (!puedeEditarGanttActual()) return;
  const proyecto = obtenerProyectoGanttActual();
  if (!proyecto || !proyecto.gantt) return;

  const ganttData = proyecto.gantt;
  const item = ganttData.items.find(i => i.id === itemId);
  if (!item) return;

  const esRelativo = esGanttModoRelativo(ganttData);
  document.getElementById("ganttItemEditId").value = item.id;
  document.getElementById("ganttItemPadreId").value = item.padreId || "";
  document.getElementById("ganttItemEsEtapa").value = item.esEtapa ? "1" : "0";
  document.getElementById("modalGanttItemTitulo").textContent = item.esEtapa ? "Editar Etapa" : "Editar Subtarea";
  document.getElementById("modalGanttItemSubtitulo").textContent = `Proyecto: ${proyecto.codigo || ''} ${proyecto.proyecto}`;
  document.getElementById("ganttItemIdBadge").textContent = item.id;
  document.getElementById("ganttItemTipoLabel").textContent = item.esEtapa ? "Etapa Principal" : `Subtarea de Etapa ${item.padreId}`;
  document.getElementById("ganttItemTarea").value = item.tarea || "";
  document.getElementById("ganttItemResponsable").value = item.responsable || "";

  configurarInputsFechaModalGantt(esRelativo);
  if (esRelativo) {
    document.getElementById("ganttItemInicio").value = item.inicioRel !== null && item.inicioRel !== undefined ? `D${item.inicioRel}` : "";
    document.getElementById("ganttItemFin").value = item.finRel !== null && item.finRel !== undefined ? `D${item.finRel}` : "";
  } else {
    document.getElementById("ganttItemInicio").value = item.inicio || "";
    document.getElementById("ganttItemFin").value = item.fin || "";
  }
  document.getElementById("ganttItemDuracion").value = item.duracion || "";
  document.getElementById("ganttItemAvance").value = Number(item.avance) || 0;
  document.getElementById("ganttItemEstado").value = item.estado || "Pendiente";
  document.getElementById("btnEliminarGanttItem").style.display = "inline-flex";

  document.getElementById("modalGanttItem").classList.add("activo");
}

function cerrarModalGanttItem() {
  const modal = document.getElementById("modalGanttItem");
  if (modal) modal.classList.remove("activo");
}

function sincronizarEstadoDesdeAvanceGantt() {
  const inpAvance = document.getElementById("ganttItemAvance");
  const selEstado = document.getElementById("ganttItemEstado");
  if (!inpAvance || !selEstado) return;
  let val = parseInt(inpAvance.value, 10);
  if (isNaN(val)) return;
  val = Math.max(0, Math.min(100, val));
  if (val >= 100) selEstado.value = "Completada";
  else if (val > 0) selEstado.value = "En curso";
  else selEstado.value = "Pendiente";
}

function recalcularDuracionModalGantt() {
  const proyecto = obtenerProyectoGanttActual();
  const esRelativo = esGanttModoRelativo(proyecto?.gantt);
  const valIni = document.getElementById("ganttItemInicio").value.trim();
  const valFin = document.getElementById("ganttItemFin").value.trim();
  const inpDur = document.getElementById("ganttItemDuracion");
  if (!valIni || !valFin) return;

  if (esRelativo) {
    const r1 = parsearDiaRelativoGantt(valIni);
    const r2 = parsearDiaRelativoGantt(valFin);
    if (r1 !== null && r2 !== null && r2 >= r1) {
      inpDur.value = r2 - r1 + 1;
    }
  } else {
    const diff = diferenciaDiasIso(valIni, valFin);
    if (diff >= 0) inpDur.value = diff + 1;
  }
}

function recalcularFinDesdeDuracionModalGantt() {
  const proyecto = obtenerProyectoGanttActual();
  const esRelativo = esGanttModoRelativo(proyecto?.gantt);
  const valIni = document.getElementById("ganttItemInicio").value.trim();
  const dur = parseInt(document.getElementById("ganttItemDuracion").value, 10);
  const inpFin = document.getElementById("ganttItemFin");
  if (!valIni || isNaN(dur) || dur <= 0) return;

  if (esRelativo) {
    const r1 = parsearDiaRelativoGantt(valIni);
    if (r1 !== null) inpFin.value = `D${r1 + dur - 1}`;
  } else {
    inpFin.value = sumarDiasIso(valIni, dur - 1);
  }
}

async function guardarItemGanttModal(e) {
  e.preventDefault();
  if (!puedeEditarGanttActual()) return;

  const proyecto = obtenerProyectoGanttActual();
  if (!proyecto) return;

  const ganttCopia = proyecto.gantt && Array.isArray(proyecto.gantt.items)
    ? JSON.parse(JSON.stringify(proyecto.gantt))
    : { actualizadoAt: new Date().toISOString(), modo: "calendario", items: [] };

  const esRelativo = esGanttModoRelativo(ganttCopia);
  const editId = document.getElementById("ganttItemEditId").value.trim();
  const padreId = document.getElementById("ganttItemPadreId").value.trim() || null;
  const esEtapa = document.getElementById("ganttItemEsEtapa").value === "1";
  const tarea = document.getElementById("ganttItemTarea").value.trim();
  const responsable = document.getElementById("ganttItemResponsable").value.trim();
  const valIni = document.getElementById("ganttItemInicio").value.trim();
  const valFin = document.getElementById("ganttItemFin").value.trim();
  let duracion = parseInt(document.getElementById("ganttItemDuracion").value, 10);
  if (isNaN(duracion) || duracion <= 0) duracion = null;

  let avance = parseInt(document.getElementById("ganttItemAvance").value, 10);
  avance = isNaN(avance) ? 0 : Math.max(0, Math.min(100, avance));
  const estado = document.getElementById("ganttItemEstado").value || "Pendiente";

  let inicio = "";
  let fin = "";
  let inicioRel = null;
  let finRel = null;

  if (esRelativo) {
    inicioRel = parsearDiaRelativoGantt(valIni);
    finRel = parsearDiaRelativoGantt(valFin);
    if (inicioRel !== null && finRel === null && duracion) finRel = inicioRel + duracion - 1;
    if (inicioRel === null && finRel !== null && duracion) inicioRel = Math.max(1, finRel - duracion + 1);
    if (inicioRel !== null && finRel !== null && !duracion) duracion = Math.max(1, finRel - inicioRel + 1);
  } else {
    inicio = parsearFechaGantt(valIni);
    fin = parsearFechaGantt(valFin);
    if (inicio && !fin && duracion) fin = sumarDiasIso(inicio, duracion - 1);
    if (!inicio && fin && duracion) inicio = sumarDiasIso(fin, -(duracion - 1));
    if (inicio && fin && !duracion) duracion = Math.max(1, diferenciaDiasIso(inicio, fin) + 1);
  }

  if (editId) {
    const idx = ganttCopia.items.findIndex(i => i.id === editId);
    if (idx === -1) return;
    ganttCopia.items[idx] = {
      ...ganttCopia.items[idx],
      tarea,
      responsable,
      inicio,
      inicioRel,
      fin,
      finRel,
      duracion,
      avance,
      estado
    };
  } else {
    const nuevoId = document.getElementById("ganttItemIdBadge").textContent.trim();
    const nuevoItem = {
      id: nuevoId,
      esEtapa,
      padreId: esEtapa ? null : padreId,
      tarea,
      responsable,
      inicio,
      inicioRel,
      duracion,
      fin,
      finRel,
      avance,
      estado
    };

    if (esEtapa) {
      ganttCopia.items.push(nuevoItem);
    } else {
      // Insertar al final del bloque de la etapa padre
      let insertIdx = ganttCopia.items.findIndex(i => i.id === padreId);
      if (insertIdx === -1) {
        ganttCopia.items.push(nuevoItem);
      } else {
        while (
          insertIdx + 1 < ganttCopia.items.length &&
          !ganttCopia.items[insertIdx + 1].esEtapa &&
          ganttCopia.items[insertIdx + 1].padreId === padreId
        ) {
          insertIdx++;
        }
        ganttCopia.items.splice(insertIdx + 1, 0, nuevoItem);
      }
    }
  }

  recalcularEtapasPadreGantt(ganttCopia.items, { forzarDesdeHijas: true });
  ganttCopia.actualizadoAt = new Date().toISOString();
  ganttCopia.editadoManualmente = true;

  try {
    await persistirGanttProyecto(proyecto, ganttCopia);
    cerrarModalGanttItem();
    renderGantt();
    if (typeof actualizarFilasPMO === "function") actualizarFilasPMO();
    if (typeof mostrarToast === "function") {
      mostrarToast("Cambios guardados en el cronograma Gantt.", "success");
    }
  } catch (err) {
    alert("Error al guardar cambios del Gantt: " + err.message);
  }
}

async function eliminarItemGanttModal() {
  if (!puedeEditarGanttActual()) return;
  const proyecto = obtenerProyectoGanttActual();
  if (!proyecto || !proyecto.gantt) return;

  const editId = document.getElementById("ganttItemEditId").value.trim();
  const esEtapa = document.getElementById("ganttItemEsEtapa").value === "1";
  if (!editId) return;

  const msg = esEtapa
    ? `¿Eliminar la Etapa ${editId} y todas sus subtareas?`
    : `¿Eliminar la Subtarea ${editId}?`;
  if (!confirm(msg)) return;

  const ganttCopia = JSON.parse(JSON.stringify(proyecto.gantt));
  ganttCopia.items = ganttCopia.items.filter(i => {
    if (i.id === editId) return false;
    if (esEtapa && !i.esEtapa && i.padreId === editId) return false;
    return true;
  });

  recalcularEtapasPadreGantt(ganttCopia.items, { forzarDesdeHijas: true });
  ganttCopia.actualizadoAt = new Date().toISOString();
  ganttCopia.editadoManualmente = true;

  try {
    const payload = ganttCopia.items.length > 0 ? ganttCopia : null;
    await persistirGanttProyecto(proyecto, payload);
    cerrarModalGanttItem();
    renderGantt();
    if (typeof actualizarFilasPMO === "function") actualizarFilasPMO();
    if (typeof mostrarToast === "function") {
      mostrarToast("Elemento eliminado del Gantt.", "info");
    }
  } catch (err) {
    alert("Error al eliminar elemento del Gantt: " + err.message);
  }
}

function exportarGanttExcelActual() {
  if (typeof XLSX === "undefined") {
    alert("La librería XLSX no está disponible.");
    return;
  }
  const proyecto = obtenerProyectoGanttActual();
  if (!proyecto || !proyecto.gantt || !Array.isArray(proyecto.gantt.items)) return;

  const esRelativo = esGanttModoRelativo(proyecto.gantt);
  const filas = [
    ["ID", "Tareas y Actividades del Proyecto", "Responsable", "Inicio", "Duración (días)", "Fin", "% Avance", "Estado"]
  ];

  proyecto.gantt.items.forEach(it => {
    const iniStr = esRelativo
      ? (it.inicioRel !== null && it.inicioRel !== undefined ? `D${it.inicioRel}` : "")
      : (it.inicio || "");
    const finStr = esRelativo
      ? (it.finRel !== null && it.finRel !== undefined ? `D${it.finRel}` : "")
      : (it.fin || "");
    filas.push([
      it.id,
      it.tarea || "",
      it.responsable || "",
      iniStr,
      it.duracion || "",
      finStr,
      (Number(it.avance) || 0) / 100,
      it.estado || "Pendiente"
    ]);
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(filas);
  ws["!cols"] = [{ wch: 8 }, { wch: 38 }, { wch: 22 }, { wch: 13 }, { wch: 15 }, { wch: 13 }, { wch: 10 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws, "Gantt");
  const codigoClean = (proyecto.codigo || "PMO").replace(/[^a-zA-Z0-9_-]/g, "_");
  XLSX.writeFile(wb, `GANTT_${codigoClean}_${new Date().toISOString().split("T")[0]}.xlsx`);
}
