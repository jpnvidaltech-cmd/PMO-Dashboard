// frontend/js/planner-import.js - Importación y Actualización desde Microsoft Planner (.csv / .xlsx)

let plannerPreviewData = [];
let plannerPlanMeta = { nombrePlan: "", fechaExport: "", areaInferida: "Trabajo" };

function normalizarCabeceraPlanner(val) {
  return String(val || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizarFechaPlanner(val) {
  if (!val) return "";
  if (val instanceof Date && !isNaN(val.getTime())) {
    return val.toISOString().split("T")[0];
  }
  const s = String(val).trim();
  const mIso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (mIso) {
    return `${mIso[1]}-${mIso[2].padStart(2, "0")}-${mIso[3].padStart(2, "0")}`;
  }
  const mLat = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (mLat) {
    const year = mLat[3].length === 2 ? `20${mLat[3]}` : mLat[3];
    return `${year}-${mLat[2].padStart(2, "0")}-${mLat[1].padStart(2, "0")}`;
  }
  return "";
}

function mapearEstadoPlanner(estadoPlanner, etiquetas = "") {
  const e = normalizarCabeceraPlanner(estadoPlanner);
  const etq = normalizarCabeceraPlanner(etiquetas);

  if (e.includes("complet")) return "Entregado";
  if (etq.includes("homolog") || etq.includes("seguridad") || etq.includes("pre-prod")) return "Homologación";
  if (etq.includes("pase a produccion") || etq.includes("produccion")) return "Listo p/ Prod.";
  if (etq.includes("testing") || etq.includes("qa") || etq.includes("prueba")) return "En Testing";
  if (etq.includes("licitacion") || etq.includes("contratacion")) return "En Licitación";
  if (etq.includes("backlog")) return "Backlog";
  if (e.includes("no iniciado") || e.includes("not started")) return "Relevamiento";
  if (e.includes("curso") || e.includes("progress")) return "En Desarrollo";
  return "Relevamiento";
}

function mapearPrioridadPlanner(priority, etiquetas = "") {
  const p = normalizarCabeceraPlanner(priority);
  const etq = normalizarCabeceraPlanner(etiquetas);

  if (etq.includes("critico") || p.includes("urgent")) return "Crítica";
  if (p.includes("importante") || p.includes("high") || p.includes("alta")) return "Alta";
  if (p.includes("baja") || p.includes("low")) return "Baja";
  return "Media";
}

const AREAS_BASE_PLANNER = [
  "Trabajo",
  "Empleo",
  "Educación",
  "Seguridad Social",
  "Infancia, Adolescencia y Familia",
  "INET",
  "Ministerio"
];

function inferirAreaDesdeTexto(texto) {
  const n = normalizarCabeceraPlanner(texto);
  if (!n) return "";

  if (n.includes("educacion") || n.includes("educativo")) return "Educación";
  if (n.includes("inet")) return "INET";
  if (n.includes("infancia") || n.includes("ninez") || n.includes("adolescencia") || n.includes("familia")) return "Infancia, Adolescencia y Familia";
  if (n.includes("seguridad social") || n.includes("seguridad")) return "Seguridad Social";
  if (n.includes("empleo")) return "Empleo";
  if (n.includes("ministerio") || n.includes("capital humano") || n.includes("mch")) return "Ministerio";
  if (n.includes("trabajo")) return "Trabajo";

  if (typeof proyectos !== "undefined" && Array.isArray(proyectos)) {
    const areasExistentes = [...new Set(proyectos.map(p => (p.area || "").trim()).filter(Boolean))];
    for (const area of areasExistentes) {
      const areaNorm = normalizarCabeceraPlanner(area);
      if (areaNorm.length >= 3 && n.includes(areaNorm)) return area;
    }
  }
  return "";
}

function inferirAreaDesdePlan(nombrePlan, fileName = "") {
  const desdePlan = inferirAreaDesdeTexto(nombrePlan);
  if (desdePlan) return { area: desdePlan, detectada: true };
  const desdeArchivo = inferirAreaDesdeTexto(fileName);
  if (desdeArchivo) return { area: desdeArchivo, detectada: true };
  return { area: "Trabajo", detectada: false };
}

function obtenerCatalogoAreasPlanner() {
  const existentes = typeof proyectos !== "undefined" && Array.isArray(proyectos)
    ? proyectos.map(p => (p.area || "").trim()).filter(Boolean)
    : [];
  return [...new Set([...AREAS_BASE_PLANNER, ...existentes])].sort((a, b) => a.localeCompare(b, "es"));
}

function poblarSelectorAreaPlanner(areaInicial, detectada) {
  const sel = document.getElementById("plannerAreaSelect");
  const customInput = document.getElementById("plannerAreaCustomInput");
  const hint = document.getElementById("plannerAreaHint");
  const chkExistentes = document.getElementById("plannerAplicarAreaExistentes");
  if (!sel) return;

  const areas = obtenerCatalogoAreasPlanner();
  if (areaInicial && !areas.includes(areaInicial)) areas.unshift(areaInicial);

  sel.innerHTML = areas.map(a => {
    const safe = a.replace(/"/g, "&quot;");
    return `<option value="${safe}">${a}</option>`;
  }).join("") + `<option value="__custom__">+ Otra Secretaría...</option>`;

  sel.value = areaInicial || "Trabajo";
  if (customInput) {
    customInput.value = "";
    customInput.style.display = "none";
  }
  if (chkExistentes) chkExistentes.checked = false;
  if (hint) {
    hint.textContent = detectada ? "Detectada automáticamente" : "No detectada en título/archivo (puedes elegirla)";
  }
}

function cambiarAreaDestinoPlanner(val) {
  const customInput = document.getElementById("plannerAreaCustomInput");
  if (customInput) {
    customInput.style.display = val === "__custom__" ? "inline-block" : "none";
    if (val === "__custom__") customInput.focus();
  }
  renderPreviewPlanner();
}

function obtenerAreaDestinoPlanner() {
  const sel = document.getElementById("plannerAreaSelect");
  const customInput = document.getElementById("plannerAreaCustomInput");
  if (!sel) return plannerPlanMeta.areaInferida || "Trabajo";
  if (sel.value === "__custom__") {
    const custom = (customInput ? customInput.value : "").trim();
    return custom || plannerPlanMeta.areaInferida || "Trabajo";
  }
  return sel.value || plannerPlanMeta.areaInferida || "Trabajo";
}

function limpiarNotasPlanner(rawNotas) {
  if (!rawNotas) return { descripcion: "", resumenReciente: "" };
  let txt = String(rawNotas).replace(/\r\n/g, "\n").trim();

  // Simplificar enlaces extensos de Outlook Web: [[Texto | Word]](https://outlook.office.com/...)
  txt = txt.replace(/\[\[([^\]]+)\]\([^)]+\)\]\([^)]+\)/g, "[$1]");
  txt = txt.replace(/\[([^\]]+)\]\(https:\/\/outlook\.office\.com\/[^)]+\)/g, "[$1]");
  // Normalizar separadores largos de guiones
  txt = txt.replace(/-{10,}/g, "\n----------------------------------------\n");

  const partes = txt.split(/\n-{10,}\n/);
  const primerBloque = (partes[0] || txt).replace(/\s+/g, " ").trim();
  const resumenReciente = primerBloque.length > 220
    ? `${primerBloque.slice(0, 217)}...`
    : primerBloque;

  return {
    descripcion: txt,
    resumenReciente
  };
}

function parsearChecklistPlanner(checklistStr, completadosStr) {
  const raw = String(checklistStr || "").trim();
  if (!raw) return [];
  const items = raw.split(";").map(s => s.trim()).filter(Boolean);
  let cantComp = 0;
  const mComp = String(completadosStr || "").match(/(\d+)\s*\/\s*(\d+)/);
  if (mComp) {
    cantComp = parseInt(mComp[1], 10) || 0;
  }

  return items.map((titulo, idx) => ({
    id: `pln-chk-${idx + 1}`,
    label: titulo,
    done: idx < cantComp || /\[(?:realizado|finalizado|completado)\]/i.test(titulo),
    origen: "planner"
  }));
}

/**
 * Parsea el archivo exportado de Microsoft Planner (.csv o .xlsx) leyendo solo
 * el primer bloque legible de tareas para evitar duplicar el bloque de GUIDs.
 */
function decodificarTextoCsvPlanner(buffer) {
  const bytes = new Uint8Array(buffer);
  let encoding = "utf-8";
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    encoding = "utf-16le";
  } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    encoding = "utf-16be";
  }
  const text = new TextDecoder(encoding).decode(bytes);
  return text.replace(/^\uFEFF/, "");
}

function esCabeceraTareasPlanner(row) {
  if (!Array.isArray(row) || row.length < 2) return false;
  const c0 = normalizarCabeceraPlanner(row[0]);
  const c1 = normalizarCabeceraPlanner(row[1]);
  return (c0.includes("id. de tarea") || c0.includes("id de tarea") || c0 === "task id") &&
         (c1.includes("nombre de la tarea") || c1 === "task name");
}

function parsearArchivoPlanner(buffer, fileName = "") {
  if (typeof XLSX === "undefined") {
    throw new Error("La librería SheetJS (XLSX) no está disponible.");
  }

  let wb;
  if (/\.csv$/i.test(fileName)) {
    const csvText = decodificarTextoCsvPlanner(buffer);
    wb = XLSX.read(csvText, { type: "string", raw: false });
    const firstRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" });
    // Si el CSV usa ';' o '\t' y quedó todo en una columna, reintentar con delimitador explícito
    if (firstRows.every(r => r.length <= 1)) {
      const sep = csvText.includes(";") ? ";" : csvText.includes("\t") ? "\t" : ",";
      wb = XLSX.read(csvText, { type: "string", raw: false, FS: sep });
    }
  } else {
    wb = XLSX.read(buffer, { type: "array", cellDates: true });
  }

  // Buscar metadatos del plan y la hoja de tareas en todas las hojas del libro
  let nombrePlan = "";
  let fechaExport = "";
  let rows = null;
  let headerIdx = -1;

  for (const sName of wb.SheetNames) {
    const sheet = wb.Sheets[sName];
    const sheetRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
    if (!sheetRows || sheetRows.length === 0) continue;

    if (!nombrePlan) {
      for (let i = 0; i < Math.min(5, sheetRows.length); i++) {
        const h0 = normalizarCabeceraPlanner(sheetRows[i][0]);
        if (h0.includes("id. de plan") || h0.includes("id de plan") || h0 === "plan id") {
          if (sheetRows[i + 1]) {
            nombrePlan = String(sheetRows[i + 1][1] || "").trim();
            fechaExport = normalizarFechaPlanner(sheetRows[i + 1][2]);
          }
          break;
        }
      }
    }

    if (headerIdx === -1) {
      const idx = sheetRows.findIndex(esCabeceraTareasPlanner);
      if (idx !== -1) {
        rows = sheetRows;
        headerIdx = idx;
      }
    }
  }

  if (headerIdx === -1 || !rows) {
    throw new Error("No se encontró la cabecera 'Id. de tarea / Nombre de la tarea' en ninguna hoja del archivo de Planner.");
  }

  const headers = rows[headerIdx].map(normalizarCabeceraPlanner);
  const idxOf = (...names) => headers.findIndex(h => names.some(n => h === n || h.includes(n)));

  const colId = idxOf("id. de tarea", "id de tarea", "task id");
  const colNombre = idxOf("nombre de la tarea", "task name");
  const colDeposito = idxOf("deposito", "bucket name");
  const colEstado = idxOf("estado", "progress");
  const colPriority = idxOf("priority", "prioridad");
  const colAsignado = idxOf("asignado a", "assigned to");
  const colCreadoPor = idxOf("creado por", "created by");
  const colCreacion = idxOf("fecha de creacion", "created date");
  const colVencimiento = idxOf("fecha de vencimiento", "due date");
  const colInicio = idxOf("fecha de inicio", "start date");
  const colCompCount = idxOf("elementos de la lista de comprobacion completados", "completed checklist");
  const colChecklist = headers.findIndex((h, i) => i !== colCompCount && (h.includes("elementos de la lista de comprobacion") || h === "checklist items"));
  const colEtiquetas = idxOf("etiquetas", "labels");
  const colNotas = idxOf("notas", "notes");

  const tareas = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length === 0) continue;

    const c0Norm = normalizarCabeceraPlanner(row[0]);
    // Cortar lectura apenas comience el segundo bloque de tareas (GUIDs) o tablas de catálogos
    if (
      c0Norm.includes("id. de tarea") ||
      c0Norm.includes("id de tarea") ||
      c0Norm === "task id" ||
      c0Norm.includes("id. de objetivo") ||
      c0Norm.includes("id. de deposito") ||
      c0Norm.includes("id. de usuario")
    ) {
      break;
    }

    const plannerId = String(row[colId] || "").trim();
    const titulo = String(row[colNombre] || "").trim();
    if (!plannerId || !titulo) continue;

    const deposito = colDeposito !== -1 ? String(row[colDeposito] || "").trim() : "";
    const estadoRaw = colEstado !== -1 ? String(row[colEstado] || "").trim() : "";
    const priorityRaw = colPriority !== -1 ? String(row[colPriority] || "").trim() : "";
    const etiquetasRaw = colEtiquetas !== -1 ? String(row[colEtiquetas] || "").trim() : "";
    const asignado = colAsignado !== -1 ? String(row[colAsignado] || "").trim() : "";
    const creadoPor = colCreadoPor !== -1 ? String(row[colCreadoPor] || "").trim() : "";
    const fechaIni = (colInicio !== -1 ? normalizarFechaPlanner(row[colInicio]) : "") ||
                     (colCreacion !== -1 ? normalizarFechaPlanner(row[colCreacion]) : "");
    const fechaLim = colVencimiento !== -1 ? normalizarFechaPlanner(row[colVencimiento]) : "";
    const checklistStr = colChecklist !== -1 ? row[colChecklist] : "";
    const compStr = colCompCount !== -1 ? row[colCompCount] : "";
    const notasInfo = limpiarNotasPlanner(colNotas !== -1 ? row[colNotas] : "");

    tareas.push({
      plannerId,
      proyecto: titulo,
      dependencias: deposito,
      estado: mapearEstadoPlanner(estadoRaw, etiquetasRaw),
      estadoPlannerRaw: estadoRaw || "En curso",
      prioridad: mapearPrioridadPlanner(priorityRaw, etiquetasRaw),
      responsable: asignado || creadoPor || "",
      solicitante: creadoPor || "",
      areaEtiqueta: inferirAreaDesdeTexto(etiquetasRaw),
      fecha: fechaIni || new Date().toISOString().split("T")[0],
      fechaLimite: fechaLim,
      checklistItems: parsearChecklistPlanner(checklistStr, compStr),
      descripcion: notasInfo.descripcion,
      proximoPaso: notasInfo.resumenReciente,
      checklistResumen: String(compStr || "").trim()
    });
  }

  if (tareas.length === 0) {
    throw new Error("No se encontraron tarjetas válidas en el archivo de Planner.");
  }

  const areaInfo = inferirAreaDesdePlan(nombrePlan, fileName);
  return {
    meta: {
      nombrePlan: nombrePlan || "Plan Planner",
      fechaExport,
      areaInferida: areaInfo.area,
      areaDetectada: areaInfo.detectada
    },
    tareas
  };
}

function abrirModalImportarPlanner() {
  if (typeof window.API !== "undefined" && !window.API.hasRole(["admin", "pmo"])) {
    alert("Acceso denegado: Su rol de solo lectura no tiene permisos para importar desde Planner.");
    return;
  }
  plannerPreviewData = [];
  const modal = document.getElementById("modalImportarPlanner");
  const fileInput = document.getElementById("plannerFileInput");
  const previewWrap = document.getElementById("plannerPreviewContainer");
  const btnConfirmar = document.getElementById("btnConfirmarImportPlanner");
  if (fileInput) fileInput.value = "";
  if (previewWrap) previewWrap.style.display = "none";
  if (btnConfirmar) btnConfirmar.disabled = true;
  if (modal) modal.classList.add("activo");
}

function cerrarModalImportarPlanner() {
  const modal = document.getElementById("modalImportarPlanner");
  if (modal) modal.classList.remove("activo");
}

async function manejarArchivoPlanner(event) {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const buffer = await file.arrayBuffer();
    const { meta, tareas } = parsearArchivoPlanner(buffer, file.name);
    plannerPlanMeta = meta;
    poblarSelectorAreaPlanner(meta.areaInferida, meta.areaDetectada);

    plannerPreviewData = tareas.map(t => {
      const existente = proyectos.find(p =>
        (p.plannerId && p.plannerId === t.plannerId) ||
        (!p.plannerId &&
          (p.proyecto || "").trim().toLowerCase() === t.proyecto.toLowerCase() &&
          (p.dependencias || "").trim().toLowerCase() === t.dependencias.toLowerCase())
      );

      return {
        ...t,
        selected: true,
        esActualizacion: Boolean(existente),
        existenteId: existente ? existente.id : null,
        codigoExistente: existente ? existente.codigo : "Nuevo REQ",
        areaExistente: existente ? (existente.area || "") : ""
      };
    });

    renderPreviewPlanner();
  } catch (err) {
    alert("No se pudo leer el archivo de Planner: " + err.message);
    event.target.value = "";
  }
}

function renderPreviewPlanner() {
  const previewWrap = document.getElementById("plannerPreviewContainer");
  const summaryEl = document.getElementById("plannerPreviewSummary");
  const tbody = document.getElementById("plannerPreviewBody");
  const btnConfirmar = document.getElementById("btnConfirmarImportPlanner");
  if (!previewWrap || !tbody) return;

  const nuevos = plannerPreviewData.filter(i => i.selected && !i.esActualizacion).length;
  const updates = plannerPreviewData.filter(i => i.selected && i.esActualizacion).length;
  const plataformas = new Set(plannerPreviewData.map(i => i.dependencias).filter(Boolean)).size;

  if (summaryEl) {
    summaryEl.innerHTML = `
      <span>Plan: <strong>${plannerPlanMeta.nombrePlan}</strong></span> •
      <span><strong>${nuevos}</strong> nuevos</span> •
      <span><strong>${updates}</strong> actualizaciones</span> •
      <span><strong>${plataformas}</strong> plataformas</span>
    `;
  }

  const areaDestinoGlobal = obtenerAreaDestinoPlanner();
  const aplicarExistentes = Boolean(document.getElementById("plannerAplicarAreaExistentes")?.checked);

  tbody.innerHTML = plannerPreviewData.map((item, idx) => {
    const safeTitle = String(item.proyecto).replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const safeDep = String(item.dependencias || "-").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const areaMostrada = item.esActualizacion && !aplicarExistentes && item.areaExistente
      ? item.areaExistente
      : (item.areaEtiqueta || areaDestinoGlobal);
    const safeArea = String(areaMostrada).replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const accionBadge = item.esActualizacion
      ? `<span class="badge-mono-code" style="background:rgba(59,130,246,0.14); color:#2563eb;">Actualizar ${item.codigoExistente}</span>`
      : `<span class="badge-mono-code" style="background:rgba(16,185,129,0.14); color:#059669;">Nuevo REQ</span>`;

    return `
      <tr>
        <td style="text-align:center;">
          <input type="checkbox" ${item.selected ? "checked" : ""} onchange="toggleSeleccionPlannerPreview(${idx}, this.checked)">
        </td>
        <td>${accionBadge}</td>
        <td><span style="font-size:12px; font-weight:500;">${safeArea}</span></td>
        <td><span class="badge-dep">${safeDep}</span></td>
        <td>
          <div style="font-weight:600; font-size:12.5px;">${safeTitle}</div>
          <div class="text-muted" style="font-size:11px;">${item.checklistResumen ? `Checklist: ${item.checklistResumen} • ` : ''}${item.responsable || 'Sin asignar'}</div>
        </td>
        <td><span style="font-size:12px;">${item.estado}</span></td>
      </tr>
    `;
  }).join("");

  previewWrap.style.display = "block";
  if (btnConfirmar) {
    btnConfirmar.disabled = plannerPreviewData.filter(i => i.selected).length === 0;
  }
}

function toggleSeleccionPlannerPreview(idx, checked) {
  if (plannerPreviewData[idx]) {
    plannerPreviewData[idx].selected = Boolean(checked);
    renderPreviewPlanner();
  }
}

function toggleTodosPlannerPreview(checked) {
  plannerPreviewData.forEach(item => {
    item.selected = Boolean(checked);
  });
  renderPreviewPlanner();
}

function confirmarImportacionPlanner() {
  if (typeof window.API !== "undefined" && !window.API.hasRole(["admin", "pmo"])) {
    alert("Acceso denegado.");
    return;
  }

  const seleccionados = plannerPreviewData.filter(i => i.selected);
  if (seleccionados.length === 0) return;

  const areaDestinoGlobal = obtenerAreaDestinoPlanner();
  const aplicarExistentes = Boolean(document.getElementById("plannerAplicarAreaExistentes")?.checked);
  let agregados = 0;
  let actualizados = 0;

  seleccionados.forEach(item => {
    const areaItem = item.areaEtiqueta || areaDestinoGlobal;
    if (item.esActualizacion && item.existenteId) {
      const idx = proyectos.findIndex(p => p.id === item.existenteId);
      if (idx !== -1) {
        const prev = proyectos[idx];
        const prevHitos = prev.hitos || { relevamiento: false, funcional: false, desarrollo: false, testeo: false, produccion: false };
        const prevExtras = Array.isArray(prevHitos.extras) ? prevHitos.extras : [];
        const manualExtras = prevExtras.filter(ext => ext && ext.origen !== "planner" && !String(ext.id || "").startsWith("pln-chk-"));
        const plannerExtras = (item.checklistItems || []).map(chk => {
          const prevChk = prevExtras.find(e => e && e.label === chk.label);
          return { ...chk, done: chk.done || Boolean(prevChk && prevChk.done) };
        });

        const prevEstadoNorm = typeof normalizarEstado === "function" ? normalizarEstado(prev.estado) : prev.estado;
        const estadoFinal = item.estado === "Entregado"
          ? "Entregado"
          : (prev.estadoManual && prevEstadoNorm ? prevEstadoNorm : item.estado);

        proyectos[idx] = {
          ...prev,
          proyecto: item.proyecto,
          area: aplicarExistentes ? areaItem : (prev.area || areaItem),
          dependencias: item.dependencias || prev.dependencias,
          estado: estadoFinal,
          estadoManual: item.estado === "Entregado" ? false : Boolean(prev.estadoManual),
          prioridad: item.prioridad,
          responsable: item.responsable || prev.responsable,
          solicitante: item.solicitante || prev.solicitante,
          fecha: prev.fecha || item.fecha,
          fechaLimite: item.fechaLimite || prev.fechaLimite,
          descripcion: item.descripcion || prev.descripcion,
          proximoPaso: item.proximoPaso || prev.proximoPaso,
          hitos: {
            ...prevHitos,
            extras: item.checklistItems && item.checklistItems.length > 0 ? [...plannerExtras, ...manualExtras] : prevExtras
          },
          tickets: Array.isArray(prev.tickets) ? prev.tickets : [],
          origen: prev.origen === "manual" ? "planner" : (prev.origen || "planner"),
          plannerId: item.plannerId
        };
        actualizados++;
        return;
      }
    }

    proyectos.push({
      id: typeof generarId === "function" ? generarId() : `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      codigo: typeof generarNuevoCodigo === "function" ? generarNuevoCodigo() : "",
      proyecto: item.proyecto,
      expediente: "",
      tipo: "Desarrollo",
      area: areaItem,
      fecha: item.fecha,
      fechaLimite: item.fechaLimite || "",
      estado: item.estado,
      prioridad: item.prioridad,
      complejidad: "Media",
      solicitante: item.solicitante || "",
      responsable: item.responsable || "",
      dependencias: item.dependencias || "",
      proveedorExterno: "",
      riesgos: "",
      proximoHito: "",
      proximoPaso: item.proximoPaso || "",
      descripcion: item.descripcion || "",
      hitos: {
        relevamiento: false,
        funcional: false,
        desarrollo: false,
        testeo: false,
        produccion: false,
        extras: item.checklistItems || []
      },
      tickets: [],
      gantt: null,
      origen: "planner",
      plannerId: item.plannerId
    });
    agregados++;
  });

  if (typeof guardar === "function") guardar();
  cerrarModalImportarPlanner();
  if (typeof renderPMO === "function") renderPMO(true);
  if (typeof renderDashboard === "function") renderDashboard();
  if (typeof renderPlanner === "function") renderPlanner();
  if (typeof renderEspacial === "function") {
    const espSec = document.getElementById("espacial");
    if (espSec && espSec.style.display !== "none") renderEspacial();
  }

  if (typeof mostrarToast === "function") {
    mostrarToast(`Planner importado: ${agregados} nuevo(s), ${actualizados} actualizado(s).`, "success");
  }
}
