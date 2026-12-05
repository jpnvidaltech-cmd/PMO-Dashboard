// js/pmo.js - Gestión de Tabla Maestra, Filtros, Ordenamiento y Tarjeta Kanban Modal

let filtroTexto = "";
let filtroTipo = "todos";
let filtroArea = "todas";
let filtrosEstados = null; // null = todos seleccionados, o Array con los estados seleccionados
let filtroPrioridad = "todas";
let filtroComplejidad = "todas";
let filtroSoloConPlazo = false; // Toggle rápido para ver únicamente iniciativas con fecha límite
let filtroSoloDirector = false; // Toggle rápido para ver temas a tratar con el Director

let columnaOrden = "id"; // Orden por defecto: ID correlativo
let direccionOrden = "asc"; // "asc" o "desc"
let proyectoSeleccionadoTarjeta = null;

// Paginación de la Matriz PMO (Default: 20 por página, selector estricto 20 | 50)
let paginaActual = 1;
let proyectosPorPagina = 20;

function obtenerIconoOrden(col) {
  if (columnaOrden === col) {
    return direccionOrden === "asc" ? "▲" : "▼";
  }
  return "⇅";
}

function obtenerProyectosFiltrados() {
  const filtrados = proyectos.filter(p => {
    const texto = filtroTexto.toLowerCase();
    const textoMatch = !filtroTexto || 
      (p.codigo || "").toLowerCase().includes(texto) ||
      (p.proyecto || "").toLowerCase().includes(texto) ||
      (p.area || "").toLowerCase().includes(texto) ||
      (p.responsable || "").toLowerCase().includes(texto) ||
      (p.solicitante || "").toLowerCase().includes(texto) ||
      (p.dependencias || "").toLowerCase().includes(texto) ||
      (p.riesgos || "").toLowerCase().includes(texto) ||
      (p.expediente || "").toLowerCase().includes(texto) ||
      (p.descripcion || "").toLowerCase().includes(texto) ||
      (Array.isArray(p.tickets) && p.tickets.some(t => (t || "").toLowerCase().includes(texto)));

    const tipoMatch = filtroTipo === "todos" || (p.tipo || "").toLowerCase() === filtroTipo.toLowerCase();
    const areaMatch = filtroArea === "todas" || (p.area || "").toLowerCase() === filtroArea.toLowerCase();
    const estadoMatch = filtrosEstados === null || 
      (Array.isArray(filtrosEstados) && filtrosEstados.some(e => e.toLowerCase() === (p.estado || "").toLowerCase()));
    const prioridadMatch = filtroPrioridad === "todas" || (p.prioridad || "").toLowerCase() === filtroPrioridad.toLowerCase();
    const complejidadMatch = filtroComplejidad === "todas" || (p.complejidad || "").toLowerCase() === filtroComplejidad.toLowerCase();
    const plazoMatch = !filtroSoloConPlazo || Boolean(p.fechaLimite && p.fechaLimite.trim() !== "");
    const directorMatch = !filtroSoloDirector || Boolean(p.destacadoDirector);

    return textoMatch && tipoMatch && areaMatch && estadoMatch && prioridadMatch && complejidadMatch && plazoMatch && directorMatch;
  });

  // Si el filtro de plazo está activo y el usuario no especificó otro orden manual distinto de ID,
  // priorizamos cronológicamente los vencimientos más cercanos
  if (filtroSoloConPlazo && columnaOrden === "id") {
    filtrados.sort((a, b) => {
      const fA = a.fechaLimite || "9999-99-99";
      const fB = b.fechaLimite || "9999-99-99";
      return direccionOrden === "asc" ? fA.localeCompare(fB) : fB.localeCompare(fA);
    });
    return filtrados;
  }

  // Aplicar ordenamiento interactivo
  filtrados.sort((a, b) => {
    if (columnaOrden === "id") {
      const codA = a.codigo || a.id || "";
      const codB = b.codigo || b.id || "";
      const numA = parseInt(codA.replace(/\D/g, "") || "0", 10);
      const numB = parseInt(codB.replace(/\D/g, "") || "0", 10);
      return direccionOrden === "asc" ? numA - numB : numB - numA;
    }

    if (columnaOrden === "prioridad") {
      // Jerarquía solicitada: Alta -> Media -> Baja
      const pesos = { "alta": 1, "media": 2, "baja": 3 };
      const pesoA = pesos[(a.prioridad || "").toLowerCase()] || 99;
      const pesoB = pesos[(b.prioridad || "").toLowerCase()] || 99;
      return direccionOrden === "asc" ? pesoA - pesoB : pesoB - pesoA;
    }

    if (columnaOrden === "area") {
      const valA = (a.area || "").toLowerCase();
      const valB = (b.area || "").toLowerCase();
      const cmp = valA.localeCompare(valB, "es");
      return direccionOrden === "asc" ? cmp : -cmp;
    }

    if (columnaOrden === "tipo") {
      const valA = (a.tipo || "").toLowerCase();
      const valB = (b.tipo || "").toLowerCase();
      const cmp = valA.localeCompare(valB, "es");
      return direccionOrden === "asc" ? cmp : -cmp;
    }

    if (columnaOrden === "proyecto") {
      const valA = (a.proyecto || "").toLowerCase();
      const valB = (b.proyecto || "").toLowerCase();
      const cmp = valA.localeCompare(valB, "es");
      return direccionOrden === "asc" ? cmp : -cmp;
    }

    return 0;
  });

  return filtrados;
}

function calcularBadgePlazo(fechaLimite) {
  if (!fechaLimite || !fechaLimite.trim()) return "";

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  const partes = fechaLimite.split("-");
  if (partes.length !== 3) {
    return `<span class="badge badge-plazo-normal">⏰ Plazo: ${fechaLimite}</span>`;
  }

  const fechaPlazo = new Date(parseInt(partes[0], 10), parseInt(partes[1], 10) - 1, parseInt(partes[2], 10));
  fechaPlazo.setHours(0, 0, 0, 0);

  const diffTiempo = fechaPlazo.getTime() - hoy.getTime();
  const diffDias = Math.round(diffTiempo / (1000 * 60 * 60 * 24));

  if (diffDias < 0) {
    const diasVencido = Math.abs(diffDias);
    return `<span class="badge badge-plazo-vencido" title="Plazo vencido hace ${diasVencido} día${diasVencido !== 1 ? 's' : ''}">🚨 Vencido: ${fechaLimite} (-${diasVencido}d)</span>`;
  } else if (diffDias === 0) {
    return `<span class="badge badge-plazo-hoy" title="Vence hoy">⚠️ Vence hoy: ${fechaLimite}</span>`;
  } else if (diffDias <= 7) {
    return `<span class="badge badge-plazo-urgente" title="Vence en ${diffDias} días">⏰ Plazo: ${fechaLimite} (${diffDias}d)</span>`;
  } else {
    return `<span class="badge badge-plazo-normal" title="Vence en ${diffDias} días">⏰ Plazo: ${fechaLimite} (${diffDias}d)</span>`;
  }
}

function renderFilasTabla(proyectosFiltrados) {
  if (proyectosFiltrados.length === 0) {
    return `
      <tr>
        <td colspan="12" style="text-align:center; padding:35px; color:#64748b;">
          No se encontraron iniciativas con los filtros aplicados.
        </td>
      </tr>
    `;
  }

  return proyectosFiltrados.map((p, index) => {
    const compClass = (p.complejidad || '').toLowerCase().replace(/\s+/g, '-');
    const esCumplimiento = (p.tipo || '').toLowerCase().includes('cumplimiento') || (p.tipo || '').toLowerCase().includes('oficio');
    const esDirector = Boolean(p.destacadoDirector);
    const codigo = p.codigo || (typeof obtenerCodigoId === 'function' ? obtenerCodigoId(p, index) : 'REQ');
    const bgStyle = esDirector ? '' : (esCumplimiento ? 'background-color: #f8fafc;' : '');
    const idKey = (p.id || p.codigo || p.proyecto || '').replace(/'/g, "\\'");

    return `
      <tr class="${esDirector ? 'row-director' : ''}" style="${bgStyle}">
        <td class="col-id">
          <div class="col-id-container">
            <button 
              type="button" 
              class="btn-star-director ${esDirector ? 'active' : ''}" 
              onclick="toggleDestacadoDirector('${idKey}')" 
              title="${esDirector ? 'Destacado para reunión con el Director (haz clic para desmarcar)' : 'Marcar para reunión con el Director'}">
              ${esDirector ? '⭐' : '☆'}
            </button>
            <span class="badge badge-id">${codigo}</span>
          </div>
        </td>
        <td class="col-proyecto">
          <strong>${p.proyecto || 'Sin Nombre'}</strong>
          ${p.expediente ? `<div style="font-size:11px; color:#1d4ed8; font-weight:600; margin-top:2px;">📁 Exp: ${p.expediente}</div>` : ''}
          <div style="display:flex; gap:8px; align-items:center; margin-top:3px; flex-wrap:wrap;">
            ${p.fecha ? `<span style="font-size:11px; color:#64748b;">📅 ${p.fecha}</span>` : ''}
            ${calcularBadgePlazo(p.fechaLimite)}
          </div>
          ${p.descripcion ? `<div style="font-size:11px; color:#64748b; margin-top:3px; line-height:1.3; cursor:help;" title="${p.descripcion.replace(/"/g, '&quot;')}">${p.descripcion.length > 95 ? p.descripcion.substring(0, 95) + '...' : p.descripcion}</div>` : ''}
        </td>
        <td class="col-area"><span class="badge badge-area">${p.area || '-'}</span></td>
        <td class="col-tipo"><span class="badge badge-tipo">${p.tipo || 'General'}</span></td>
        <td class="col-estado"><span class="badge badge-estado ${typeof obtenerClaseEstado === 'function' ? obtenerClaseEstado(p.estado) : ''}">${p.estado || '-'}</span></td>
        <td class="col-prioridad"><span class="badge badge-${(p.prioridad || 'media').toLowerCase()}">${p.prioridad || 'Media'}</span></td>
        <td class="col-complejidad"><span class="badge badge-comp-${compClass}">${p.complejidad || '-'}</span></td>
        <td class="col-solicitante"><small>${p.solicitante || '-'}</small></td>
        <td class="col-responsable"><small><strong>${p.responsable || '-'}</strong></small></td>
        <td class="col-dep-riesgo">
          ${p.dependencias ? `<div><small>🔗 <strong>Dep:</strong> ${p.dependencias}</small></div>` : ''}
          ${p.riesgos ? `<div><small style="color:#b91c1c;">⚠️ <strong>Riesgo:</strong> ${p.riesgos}</small></div>` : ''}
          ${!p.dependencias && !p.riesgos ? '-' : ''}
        </td>
        <td class="col-hito-paso">
          ${p.proximoHito ? `<div><small style="color:#2563eb; font-weight:600;">🎯 ${p.proximoHito}</small></div>` : ''}
          <small class="text-muted">${p.proximoPaso || '-'}</small>
        </td>
        <td class="col-acciones">
          <button class="btn-icon" title="Observar detalle completo (Solo lectura)" onclick="verProyecto('${p.id || p.proyecto}')">👁️</button>
          <button class="btn-icon btn-kanban" title="Ver Tarjeta Kanban / Hitos" onclick="abrirModalTarjetaKanban('${p.id || p.proyecto}')">📋</button>
          <button class="btn-icon rbac-write" title="Editar proyecto" onclick="editarProyecto('${p.id || p.proyecto}')">✏️</button>
          <button class="btn-icon btn-danger rbac-write" title="Eliminar proyecto" onclick="eliminarProyecto('${p.id || p.proyecto}')">🗑️</button>
        </td>
      </tr>
    `;
  }).join('');
}

// Paginación y Filtrado - Helpers
const ESTADOS_CANONICOS = [
  "Backlog / Pendiente de Priorización",
  "En Relevamiento y Análisis",
  "En Desarrollo",
  "En Testing / Validación",
  "Listo para Producción",
  "En Proceso de Contratación / Licitación",
  "Finalizado / Entregado"
];

function obtenerListaTodosLosEstados() {
  const deProyectos = proyectos.map(p => p.estado).filter(Boolean);
  const unicos = [...new Set([...ESTADOS_CANONICOS, ...deProyectos])];
  return unicos;
}

function obtenerTextoTriggerEstado() {
  const todos = obtenerListaTodosLosEstados();
  if (filtrosEstados === null || filtrosEstados.length === todos.length) {
    return "Estado: Todos";
  }
  if (filtrosEstados.length === 0) {
    return "Estado: Ninguno";
  }
  if (filtrosEstados.length === 1) {
    return `Estado: ${filtrosEstados[0]}`;
  }
  // Verificar si es exactamente el caso "Sin Finalizados"
  const soloSinFinalizados = todos.filter(e => !e.toLowerCase().includes("finalizado") && !e.toLowerCase().includes("entregado"));
  if (
    filtrosEstados.length === soloSinFinalizados.length &&
    soloSinFinalizados.every(e => filtrosEstados.includes(e))
  ) {
    return "Estado: Sin Finalizados";
  }
  return `Estado: ${filtrosEstados.length} selecc.`;
}

function obtenerTituloTooltipEstados() {
  const todos = obtenerListaTodosLosEstados();
  if (filtrosEstados === null || filtrosEstados.length === todos.length) {
    return "Todos los estados seleccionados";
  }
  if (filtrosEstados.length === 0) {
    return "Ningún estado seleccionado";
  }
  return "Estados activos: " + filtrosEstados.join(", ");
}

function actualizarTriggerEstadosUI() {
  const trigger = document.getElementById("multiselectEstadoTrigger");
  const label = document.getElementById("multiselectEstadoLabel");
  if (label) {
    label.textContent = obtenerTextoTriggerEstado();
  }
  if (trigger) {
    trigger.title = obtenerTituloTooltipEstados();
    if (filtrosEstados !== null) {
      trigger.classList.add("active-filters");
    } else {
      trigger.classList.remove("active-filters");
    }
  }
}

function toggleDropdownEstados(e) {
  if (e) e.stopPropagation();
  const menu = document.getElementById("multiselectEstadoMenu");
  const trigger = document.getElementById("multiselectEstadoTrigger");
  if (!menu) return;
  const estaAbierto = menu.classList.contains("is-open");
  if (estaAbierto) {
    menu.classList.remove("is-open");
    if (trigger) trigger.classList.remove("is-open");
  } else {
    menu.classList.add("is-open");
    if (trigger) trigger.classList.add("is-open");
  }
}

function cerrarDropdownEstados() {
  const menu = document.getElementById("multiselectEstadoMenu");
  const trigger = document.getElementById("multiselectEstadoTrigger");
  if (menu) menu.classList.remove("is-open");
  if (trigger) trigger.classList.remove("is-open");
}

function toggleEstadoCheckbox(estadoNombre, estaCheckeado) {
  const todos = obtenerListaTodosLosEstados();
  if (filtrosEstados === null) {
    filtrosEstados = [...todos];
  }

  if (estaCheckeado) {
    if (!filtrosEstados.includes(estadoNombre)) {
      filtrosEstados.push(estadoNombre);
    }
    if (filtrosEstados.length === todos.length) {
      filtrosEstados = null;
    }
  } else {
    filtrosEstados = filtrosEstados.filter(e => e !== estadoNombre);
  }

  paginaActual = 1;
  actualizarTriggerEstadosUI();
  actualizarFilasPMO();
}

function seleccionarTodosEstados(marcar) {
  const todos = obtenerListaTodosLosEstados();
  if (marcar) {
    filtrosEstados = null;
  } else {
    filtrosEstados = [];
  }
  const checkboxes = document.querySelectorAll("#multiselectEstadoList input[type='checkbox']");
  checkboxes.forEach(cb => {
    cb.checked = marcar;
  });

  paginaActual = 1;
  actualizarTriggerEstadosUI();
  actualizarFilasPMO();
}

function excluirFinalizadosEstados() {
  const todos = obtenerListaTodosLosEstados();
  filtrosEstados = todos.filter(e => !e.toLowerCase().includes("finalizado") && !e.toLowerCase().includes("entregado"));

  const checkboxes = document.querySelectorAll("#multiselectEstadoList input[type='checkbox']");
  checkboxes.forEach(cb => {
    const val = cb.value;
    cb.checked = !val.toLowerCase().includes("finalizado") && !val.toLowerCase().includes("entregado");
  });

  paginaActual = 1;
  actualizarTriggerEstadosUI();
  actualizarFilasPMO();
}

function hayFiltrosActivosPMO() {
  return Boolean(
    filtroTexto || 
    filtroTipo !== "todos" || 
    filtroArea !== "todas" || 
    filtrosEstados !== null || 
    filtroPrioridad !== "todas" || 
    filtroComplejidad !== "todas" ||
    filtroSoloConPlazo ||
    filtroSoloDirector
  );
}

function actualizarEstadoBotonLimpiar() {
  const btn = document.getElementById("pmoBtnClearFilters");
  if (!btn) return;
  if (hayFiltrosActivosPMO()) {
    btn.classList.add("active-filters");
  } else {
    btn.classList.remove("active-filters");
  }
}

function toggleFiltroSoloConPlazo() {
  filtroSoloConPlazo = !filtroSoloConPlazo;
  paginaActual = 1;
  actualizarEstadoBotonPlazoUI();
  actualizarFilasPMO();
}

function actualizarEstadoBotonPlazoUI() {
  const btn = document.getElementById("pmoBtnTogglePlazo");
  if (!btn) return;
  const conteoConPlazo = proyectos.filter(p => p.fechaLimite && p.fechaLimite.trim() !== "").length;

  if (filtroSoloConPlazo) {
    btn.classList.add("active");
    btn.innerHTML = `⏰ Con Plazo <span class="badge-plazo-count">${conteoConPlazo}</span>`;
    btn.title = "Filtro activo: mostrando solo iniciativas con plazo (haz clic para desactivar)";
  } else {
    btn.classList.remove("active");
    btn.innerHTML = `⏰ Solo con Plazo ${conteoConPlazo > 0 ? `<span class="badge-plazo-count">${conteoConPlazo}</span>` : ''}`;
    btn.title = "Filtrar para ver únicamente iniciativas con plazo o fecha de vencimiento fijada";
  }
}

function toggleFiltroSoloDirector() {
  filtroSoloDirector = !filtroSoloDirector;
  paginaActual = 1;
  actualizarEstadoBotonDirectorUI();
  actualizarFilasPMO();
}

function actualizarEstadoBotonDirectorUI() {
  const btn = document.getElementById("pmoBtnToggleDirector");
  if (!btn) return;
  const conteoDirector = proyectos.filter(p => Boolean(p.destacadoDirector)).length;

  if (filtroSoloDirector) {
    btn.classList.add("active");
    btn.innerHTML = `👔 Temas Director <span class="badge-director-count">${conteoDirector}</span>`;
    btn.title = "Filtro activo: mostrando solo iniciativas para el Director (haz clic para desactivar)";
  } else {
    btn.classList.remove("active");
    btn.innerHTML = `👔 Temas Director ${conteoDirector > 0 ? `<span class="badge-director-count">${conteoDirector}</span>` : ''}`;
    btn.title = "Filtrar para ver únicamente iniciativas marcadas para tratar con el Director";
  }
}

function toggleDestacadoDirector(id) {
  const p = proyectos.find(item => item.id === id || item.codigo === id || item.proyecto === id);
  if (!p) return;
  p.destacadoDirector = !p.destacadoDirector;
  guardar();
  actualizarFilasPMO();
  mostrarToast(
    p.destacadoDirector 
      ? `Iniciativa [${p.codigo || 'REQ'}] marcada para reunión con el Director ⭐` 
      : `Iniciativa [${p.codigo || 'REQ'}] desmarcada de reunión con el Director`,
    p.destacadoDirector ? "success" : "info"
  );
}

function limpiarFiltrosPMO() {
  filtroTexto = "";
  filtroTipo = "todos";
  filtroArea = "todas";
  filtrosEstados = null;
  filtroPrioridad = "todas";
  filtroComplejidad = "todas";
  filtroSoloConPlazo = false;
  filtroSoloDirector = false;
  paginaActual = 1;
  renderPMO(true);
}

function obtenerProyectosPaginados(filtrados) {
  const total = filtrados.length;
  const totalPaginas = Math.max(1, Math.ceil(total / proyectosPorPagina));

  if (paginaActual > totalPaginas) {
    paginaActual = totalPaginas;
  }
  if (paginaActual < 1) {
    paginaActual = 1;
  }

  const inicioIdx = (paginaActual - 1) * proyectosPorPagina;
  const finIdx = Math.min(inicioIdx + proyectosPorPagina, total);
  const items = filtrados.slice(inicioIdx, finIdx);

  return {
    items,
    inicio: total === 0 ? 0 : inicioIdx + 1,
    fin: finIdx,
    total,
    totalPaginas,
    paginaActual
  };
}

function generarNumerosPaginacion(paginaActual, totalPaginas) {
  if (totalPaginas <= 7) {
    return Array.from({ length: totalPaginas }, (_, i) => i + 1);
  }
  const pags = [1];
  if (paginaActual > 3) {
    pags.push("...");
  }
  const start = Math.max(2, paginaActual - 1);
  const end = Math.min(totalPaginas - 1, paginaActual + 1);
  for (let i = start; i <= end; i++) {
    pags.push(i);
  }
  if (paginaActual < totalPaginas - 2) {
    pags.push("...");
  }
  pags.push(totalPaginas);
  return pags;
}

function renderControlesPaginacion(info) {
  const { inicio, fin, total, totalPaginas, paginaActual } = info;

  const paginasArr = generarNumerosPaginacion(paginaActual, totalPaginas);
  const botonesPaginaHtml = paginasArr.map(p => {
    if (p === "...") {
      return `<span class="pagination-ellipsis">&hellip;</span>`;
    }
    return `
      <button 
        type="button"
        class="btn-page ${p === paginaActual ? 'active' : ''}" 
        onclick="cambiarPaginaPMO(${p})"
        title="Ir a página ${p}">
        ${p}
      </button>
    `;
  }).join('');

  const textoInfo = total === 0 
    ? `Mostrando <strong>0</strong> iniciativas` 
    : `Mostrando <strong>${inicio}–${fin}</strong> de <strong>${total}</strong> iniciativas <span style="color:#94a3b8; font-size:12px; margin-left:4px;">(Pág. ${paginaActual} de ${totalPaginas})</span>`;

  return `
    <div class="pagination-info">
      ${textoInfo}
    </div>

    <div class="pagination-buttons">
      <button 
        type="button"
        class="btn-page btn-page-nav" 
        ${paginaActual <= 1 ? 'disabled' : ''} 
        onclick="cambiarPaginaPMO(${paginaActual - 1})"
        title="Página anterior">
        &laquo; Anterior
      </button>
      <div class="pagination-numbers">
        ${botonesPaginaHtml}
      </div>
      <button 
        type="button"
        class="btn-page btn-page-nav" 
        ${paginaActual >= totalPaginas ? 'disabled' : ''} 
        onclick="cambiarPaginaPMO(${paginaActual + 1})"
        title="Página siguiente">
        Siguiente &raquo;
      </button>
    </div>

    <div class="pagination-size">
      <label for="pmoPageSizeSelect" style="font-size:12px; color:var(--text-muted); font-weight:500;">Mostrar:</label>
      <select id="pmoPageSizeSelect" class="page-size-select" onchange="cambiarProyectosPorPagina(this.value)">
        <option value="20" ${proyectosPorPagina === 20 ? 'selected' : ''}>20 por pág.</option>
        <option value="50" ${proyectosPorPagina === 50 ? 'selected' : ''}>50 por pág.</option>
      </select>
    </div>
  `;
}

function cambiarPaginaPMO(nuevaPagina) {
  paginaActual = parseInt(nuevaPagina, 10) || 1;
  actualizarFilasPMO();
}

function cambiarProyectosPorPagina(nuevoTamano) {
  proyectosPorPagina = parseInt(nuevoTamano, 10) || 20;
  paginaActual = 1;
  actualizarFilasPMO();
}

// Actualiza ÚNICAMENTE las filas de la tabla y controles de paginación sin recrear el DOM del input (conserva foco y cursor 100%)
function actualizarFilasPMO() {
  const tbody = document.getElementById("pmoTableBody");
  const footer = document.getElementById("pmoPaginationFooter");
  const filtrados = obtenerProyectosFiltrados();
  const paginado = obtenerProyectosPaginados(filtrados);

  if (tbody) {
    tbody.innerHTML = renderFilasTabla(paginado.items);
  }
  if (footer) {
    footer.innerHTML = renderControlesPaginacion(paginado);
  }
  actualizarEstadoBotonLimpiar();
  actualizarTriggerEstadosUI();
  actualizarEstadoBotonPlazoUI();
  actualizarEstadoBotonDirectorUI();
}

// Ordenamiento de columnas con actualización instantánea
function ordenarPMO(col) {
  if (columnaOrden === col) {
    direccionOrden = direccionOrden === "asc" ? "desc" : "asc";
  } else {
    columnaOrden = col;
    direccionOrden = "asc";
  }
  paginaActual = 1;
  actualizarFilasPMO();
  actualizarEncabezadosOrden();
}

function actualizarEncabezadosOrden() {
  const headers = document.querySelectorAll("#pmoTable th.th-sortable");
  headers.forEach(th => {
    const colAttr = th.getAttribute("data-col");
    if (colAttr === columnaOrden) {
      th.className = `col-${colAttr} th-sortable sorted-${direccionOrden}`;
      const icon = th.querySelector(".sort-icon");
      if (icon) icon.textContent = direccionOrden === "asc" ? "▲" : "▼";
    } else if (colAttr) {
      th.className = `col-${colAttr} th-sortable`;
      const icon = th.querySelector(".sort-icon");
      if (icon) icon.textContent = "⇅";
    }
  });
}

function renderPMO(forzarReconstruccion = false) {
  const contenedor = document.getElementById("pmo");
  if (!contenedor) return;

  const tbodyExistente = document.getElementById("pmoTableBody");
  const inputExistente = document.getElementById("pmoSearchInput");

  // Si la estructura ya existe y no se forzó reconstrucción, solo actualizamos las filas
  if (tbodyExistente && inputExistente && !forzarReconstruccion) {
    actualizarFilasPMO();
    return;
  }

  // Extraer opciones únicas para filtros dinámicos
  const tiposUnicos = [...new Set(proyectos.map(p => p.tipo).filter(Boolean))];
  const areasUnicas = [...new Set(proyectos.map(p => p.area).filter(Boolean))];
  const todosLosEstados = obtenerListaTodosLosEstados();
  const proyectosFiltrados = obtenerProyectosFiltrados();
  const paginado = obtenerProyectosPaginados(proyectosFiltrados);
  const hayFiltros = hayFiltrosActivosPMO();
  const conteoConPlazo = proyectos.filter(p => p.fechaLimite && p.fechaLimite.trim() !== "").length;
  const conteoDirector = proyectos.filter(p => Boolean(p.destacadoDirector)).length;

  // Conteo por estado para el menú multiselección
  const conteoPorEstado = {};
  proyectos.forEach(p => {
    const est = p.estado || "Sin Estado";
    conteoPorEstado[est] = (conteoPorEstado[est] || 0) + 1;
  });

  const itemsDropdownHtml = todosLosEstados.map(estado => {
    const claseBadge = typeof obtenerClaseEstado === "function" ? obtenerClaseEstado(estado) : "";
    const estaCheckeado = filtrosEstados === null || filtrosEstados.includes(estado);
    const conteo = conteoPorEstado[estado] || 0;

    return `
      <label class="multiselect-item" onclick="event.stopPropagation()">
        <input 
          type="checkbox" 
          value="${estado.replace(/"/g, '&quot;')}" 
          ${estaCheckeado ? 'checked' : ''} 
          onchange="toggleEstadoCheckbox('${estado.replace(/'/g, "\\'")}', this.checked)"
        />
        <span class="ms-badge-dot ${claseBadge}"></span>
        <span class="multiselect-item-label">${estado}</span>
        <span class="multiselect-item-count">(${conteo})</span>
      </label>
    `;
  }).join('');

  contenedor.innerHTML = `
    <div class="card">
      <div class="card-header" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div>
          <h2>Matriz PMO de Proyectos (${proyectos.length} Iniciativas)</h2>
          <p class="text-muted">Cartera integral: Desarrollos, Contrataciones, Infraestructura y Oficios / Auditorías.</p>
        </div>
        <button class="btn btn-primary rbac-write" onclick="abrirModalProyecto()">
          + Nuevo Proyecto / Solicitud
        </button>
      </div>

      <!-- Barra de Filtros y Búsqueda Multidimensional -->
      <div class="filters-bar">
        <div class="search-box">
          <input 
            type="text" 
            id="pmoSearchInput" 
            placeholder="🔍 Buscar por ID, nombre, área, expediente, solicitante..." 
            value="${filtroTexto}" 
            oninput="filtrarPMO(event)"
          />
        </div>

        <div class="select-filters">
          <select onchange="cambiarFiltroArea(this.value)">
            <option value="todas" ${filtroArea === 'todas' ? 'selected' : ''}>Área: Todas</option>
            ${areasUnicas.map(a => `<option value="${a}" ${filtroArea.toLowerCase() === a.toLowerCase() ? 'selected' : ''}>${a}</option>`).join('')}
          </select>

          <select onchange="cambiarFiltroTipo(this.value)">
            <option value="todos" ${filtroTipo === 'todos' ? 'selected' : ''}>Tipo: Todos</option>
            ${tiposUnicos.map(t => `<option value="${t}" ${filtroTipo.toLowerCase() === t.toLowerCase() ? 'selected' : ''}>${t}</option>`).join('')}
          </select>

          <!-- Filtro de Selección Múltiple para Estados -->
          <div class="multiselect-wrapper" id="multiselectEstadoWrapper" onclick="event.stopPropagation()">
            <button 
              type="button" 
              class="multiselect-trigger ${filtrosEstados !== null ? 'active-filters' : ''}" 
              id="multiselectEstadoTrigger" 
              onclick="toggleDropdownEstados(event)"
              title="${obtenerTituloTooltipEstados()}">
              <span id="multiselectEstadoLabel">${obtenerTextoTriggerEstado()}</span>
              <span class="multiselect-arrow">▾</span>
            </button>

            <div class="multiselect-menu" id="multiselectEstadoMenu" onclick="event.stopPropagation()">
              <div class="multiselect-header-actions">
                <button type="button" class="btn-ms-action" onclick="seleccionarTodosEstados(true)">Todos</button>
                <span class="ms-divider">|</span>
                <button type="button" class="btn-ms-action" onclick="seleccionarTodosEstados(false)">Ninguno</button>
                <span class="ms-divider">|</span>
                <button type="button" class="btn-ms-action btn-ms-highlight" onclick="excluirFinalizadosEstados()" title="Ocultar iniciativas finalizadas y ver solo activas">
                  🚫 Sin Finalizados
                </button>
              </div>
              <div class="multiselect-items-list" id="multiselectEstadoList">
                ${itemsDropdownHtml}
              </div>
            </div>
          </div>

          <select onchange="cambiarFiltroPrioridad(this.value)">
            <option value="todas" ${filtroPrioridad === 'todas' ? 'selected' : ''}>Prioridad: Todas</option>
            <option value="alta" ${filtroPrioridad === 'alta' ? 'selected' : ''}>Alta</option>
            <option value="media" ${filtroPrioridad === 'media' ? 'selected' : ''}>Media</option>
            <option value="baja" ${filtroPrioridad === 'baja' ? 'selected' : ''}>Baja</option>
          </select>

          <select onchange="cambiarFiltroComplejidad(this.value)">
            <option value="todas" ${filtroComplejidad === 'todas' ? 'selected' : ''}>Complejidad: Todas</option>
            <option value="muy alta" ${filtroComplejidad === 'muy alta' ? 'selected' : ''}>Muy Alta</option>
            <option value="alta" ${filtroComplejidad === 'alta' ? 'selected' : ''}>Alta</option>
            <option value="media" ${filtroComplejidad === 'media' ? 'selected' : ''}>Media</option>
            <option value="baja" ${filtroComplejidad === 'baja' ? 'selected' : ''}>Baja</option>
          </select>

          <!-- Botón Toggle de Foco: Solo con Plazo / Vencimiento -->
          <button 
            type="button" 
            id="pmoBtnTogglePlazo" 
            class="btn-toggle-plazo ${filtroSoloConPlazo ? 'active' : ''}" 
            onclick="toggleFiltroSoloConPlazo()" 
            title="${filtroSoloConPlazo ? 'Filtro activo: mostrando solo iniciativas con plazo (haz clic para desactivar)' : 'Filtrar para ver únicamente iniciativas con plazo o fecha de vencimiento fijada'}">
            ⏰ ${filtroSoloConPlazo ? 'Con Plazo' : 'Solo con Plazo'} ${conteoConPlazo > 0 ? `<span class="badge-plazo-count">${conteoConPlazo}</span>` : ''}
          </button>

          <!-- Botón Toggle de Foco: Temas Director -->
          <button 
            type="button" 
            id="pmoBtnToggleDirector" 
            class="btn-toggle-director ${filtroSoloDirector ? 'active' : ''}" 
            onclick="toggleFiltroSoloDirector()" 
            title="${filtroSoloDirector ? 'Filtro activo: mostrando solo iniciativas para el Director (haz clic para desactivar)' : 'Filtrar para ver únicamente iniciativas marcadas para tratar con el Director'}">
            👔 Temas Director ${conteoDirector > 0 ? `<span class="badge-director-count">${conteoDirector}</span>` : ''}
          </button>

          <button 
            type="button" 
            id="pmoBtnClearFilters" 
            class="btn-clear-filters ${hayFiltros ? 'active-filters' : ''}" 
            onclick="limpiarFiltrosPMO()" 
            title="Limpiar y restablecer todos los filtros aplicados">
            🧹 Limpiar Filtros
          </button>
        </div>
      </div>

      <!-- Tabla de Datos con Tbody Identificado y Encabezados Ordenables -->
      <div class="table-responsive">
        <table class="data-table" id="pmoTable">
          <thead>
            <tr>
              <th class="col-id th-sortable ${columnaOrden === 'id' ? 'sorted-' + direccionOrden : ''}" data-col="id" onclick="ordenarPMO('id')" title="Ordenar por ID">
                ID <span class="sort-icon">${obtenerIconoOrden('id')}</span>
              </th>
              <th class="col-proyecto th-sortable ${columnaOrden === 'proyecto' ? 'sorted-' + direccionOrden : ''}" data-col="proyecto" onclick="ordenarPMO('proyecto')" title="Ordenar por Requerimiento">
                Iniciativa / Requerimiento <span class="sort-icon">${obtenerIconoOrden('proyecto')}</span>
              </th>
              <th class="col-area th-sortable ${columnaOrden === 'area' ? 'sorted-' + direccionOrden : ''}" data-col="area" onclick="ordenarPMO('area')" title="Ordenar por Área">
                Área <span class="sort-icon">${obtenerIconoOrden('area')}</span>
              </th>
              <th class="col-tipo th-sortable ${columnaOrden === 'tipo' ? 'sorted-' + direccionOrden : ''}" data-col="tipo" onclick="ordenarPMO('tipo')" title="Ordenar por Tipo">
                Tipo <span class="sort-icon">${obtenerIconoOrden('tipo')}</span>
              </th>
              <th class="col-estado">Estado</th>
              <th class="col-prioridad th-sortable ${columnaOrden === 'prioridad' ? 'sorted-' + direccionOrden : ''}" data-col="prioridad" onclick="ordenarPMO('prioridad')" title="Ordenar por Prioridad (Alta -> Media -> Baja)">
                Prioridad <span class="sort-icon">${obtenerIconoOrden('prioridad')}</span>
              </th>
              <th class="col-complejidad">Complejidad</th>
              <th class="col-solicitante">Solicitante</th>
              <th class="col-responsable">Responsable</th>
              <th class="col-dep-riesgo">Dependencias / Riesgos</th>
              <th class="col-hito-paso">Próximo Hito y Paso</th>
              <th class="col-acciones">Acciones</th>
            </tr>
          </thead>
          <tbody id="pmoTableBody">
            ${renderFilasTabla(paginado.items)}
          </tbody>
        </table>
      </div>
      <div class="table-footer pmo-table-footer" id="pmoPaginationFooter">
        ${renderControlesPaginacion(paginado)}
      </div>
    </div>
  `;
}

function filtrarPMO(e) {
  filtroTexto = e.target.value;
  paginaActual = 1;
  actualizarFilasPMO();
}

function cambiarFiltroArea(val) {
  filtroArea = val;
  paginaActual = 1;
  actualizarFilasPMO();
}

function cambiarFiltroTipo(val) {
  filtroTipo = val;
  paginaActual = 1;
  actualizarFilasPMO();
}

function cambiarFiltroEstado(val) {
  if (val === "todos") {
    filtrosEstados = null;
  } else {
    filtrosEstados = [val];
  }
  paginaActual = 1;
  actualizarTriggerEstadosUI();
  actualizarFilasPMO();
}

function cambiarFiltroPrioridad(val) {
  filtroPrioridad = val;
  paginaActual = 1;
  actualizarFilasPMO();
}

function cambiarFiltroComplejidad(val) {
  filtroComplejidad = val;
  paginaActual = 1;
  actualizarFilasPMO();
}

// Modal Pop-Up para visualizar Tarjeta Kanban de un proyecto
function abrirModalTarjetaKanban(id) {
  const p = proyectos.find(item => item.id === id || item.proyecto === id || item.codigo === id);
  if (!p) return;

  proyectoSeleccionadoTarjeta = p;
  const indexMaster = proyectos.findIndex(item => item.id === p.id || item.proyecto === p.proyecto);
  const modal = document.getElementById("modalTarjetaKanban");
  const titulo = document.getElementById("modalTarjetaTitulo");
  const cuerpo = document.getElementById("modalTarjetaCuerpo");

  const codigo = p.codigo || (typeof obtenerCodigoId === 'function' ? obtenerCodigoId(p, indexMaster) : 'REQ');

  if (titulo) {
    titulo.innerHTML = `📋 Tarjeta de Seguimiento &bull; <span style="color:#2563eb;">${codigo}</span>: ${p.proyecto}`;
  }

  if (cuerpo && typeof generarHtmlTarjetaKanban === "function") {
    cuerpo.innerHTML = generarHtmlTarjetaKanban(p, indexMaster, true);
  }

  if (modal) {
    modal.classList.add("activo");
  }
}

function cerrarModalTarjetaKanban() {
  const modal = document.getElementById("modalTarjetaKanban");
  if (modal) modal.classList.remove("activo");
  proyectoSeleccionadoTarjeta = null;
}

function cerrarModalTarjetaKanbanAlClickAfuera(e) {
  if (e.target && e.target.id === "modalTarjetaKanban") {
    cerrarModalTarjetaKanban();
  }
}

function editarDesdeTarjeta() {
  if (!proyectoSeleccionadoTarjeta) return;
  const idParaEditar = proyectoSeleccionadoTarjeta.id || proyectoSeleccionadoTarjeta.proyecto;
  cerrarModalTarjetaKanban();
  abrirModalProyecto(idParaEditar);
}

// Modal para agregar, editar o observar proyecto (solo lectura)
function abrirModalProyecto(proyectoId = null, soloLectura = false) {
  if (!soloLectura && typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    alert("Acceso denegado: Su rol de solo lectura no tiene permisos para crear o modificar iniciativas.");
    return;
  }
  const modal = document.getElementById("modalProyecto");
  const form = document.getElementById("formProyecto");
  if (!modal || !form) return;

  form.reset();
  form.dataset.readonly = soloLectura ? "true" : "false";
  document.getElementById("modalProyectoId").value = "";
  document.getElementById("modalProyectoTitulo").innerText = "Nuevo Proyecto / Requerimiento";
  if (document.getElementById("form_tickets")) document.getElementById("form_tickets").value = "";
  if (document.getElementById("form_destacadoDirector")) document.getElementById("form_destacadoDirector").checked = false;

  if (proyectoId) {
    const p = proyectos.find(item => (item.id === proyectoId || item.proyecto === proyectoId || item.codigo === proyectoId));
    if (p) {
      const prefijoTitulo = soloLectura ? "Detalle de Requerimiento" : "Editar Requerimiento";
      const sufijoTitulo = soloLectura ? " (Solo Lectura)" : "";
      document.getElementById("modalProyectoTitulo").innerText = `${prefijoTitulo} [${p.codigo || 'REQ'}]${sufijoTitulo}`;
      document.getElementById("modalProyectoId").value = p.id || p.proyecto;
      document.getElementById("form_nombre").value = p.proyecto || "";
      document.getElementById("form_tipo").value = p.tipo || "Desarrollo";
      document.getElementById("form_area").value = p.area || "";
      document.getElementById("form_fecha").value = p.fecha || "";
      if (document.getElementById("form_fechaLimite")) document.getElementById("form_fechaLimite").value = p.fechaLimite || "";
      if (document.getElementById("form_expediente")) document.getElementById("form_expediente").value = p.expediente || "";
      document.getElementById("form_estado").value = p.estado || "En Relevamiento y Análisis";
      document.getElementById("form_prioridad").value = p.prioridad || "Media";
      document.getElementById("form_complejidad").value = p.complejidad || "Media";
      if (document.getElementById("form_destacadoDirector")) {
        document.getElementById("form_destacadoDirector").checked = Boolean(p.destacadoDirector);
      }
      document.getElementById("form_solicitante").value = p.solicitante || "";
      document.getElementById("form_responsable").value = p.responsable || "";
      document.getElementById("form_dependencias").value = p.dependencias || "";
      document.getElementById("form_riesgos").value = p.riesgos || "";
      document.getElementById("form_proximoHito").value = p.proximoHito || "";
      if (document.getElementById("form_proximoPaso")) document.getElementById("form_proximoPaso").value = p.proximoPaso || "";
      if (document.getElementById("form_tickets")) {
        document.getElementById("form_tickets").value = Array.isArray(p.tickets) ? p.tickets.join(", ") : (p.tickets || "");
      }
      if (document.getElementById("form_descripcion")) document.getElementById("form_descripcion").value = p.descripcion || "";
    }
  }

  // Bloquear o desbloquear campos según modo lectura / edición
  form.querySelectorAll("input, select, textarea").forEach(el => {
    if (el.type === "hidden") return;
    el.disabled = soloLectura;
  });

  const btnGuardar = document.getElementById("btnGuardarModalProyecto");
  const btnCancelar = document.getElementById("btnCancelarModalProyecto");
  if (btnGuardar) btnGuardar.style.display = soloLectura ? "none" : "";
  if (btnCancelar) btnCancelar.textContent = soloLectura ? "Cerrar" : "Cancelar";

  modal.classList.add("activo");
}

function cerrarModalProyecto() {
  const modal = document.getElementById("modalProyecto");
  if (modal) modal.classList.remove("activo");
}

function guardarProyectoDesdeModal(e) {
  e.preventDefault();
  const form = document.getElementById("formProyecto");
  if (form && form.dataset.readonly === "true") {
    return;
  }
  if (typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    alert("Acceso denegado: Su rol de solo lectura no tiene permisos para crear o modificar iniciativas.");
    return;
  }
  const idExistente = document.getElementById("modalProyectoId").value;
  const nombre = document.getElementById("form_nombre").value.trim();

  if (!nombre) {
    alert("El nombre del proyecto es obligatorio.");
    return;
  }

  const datos = {
    proyecto: nombre,
    tipo: document.getElementById("form_tipo").value,
    area: document.getElementById("form_area").value.trim(),
    fecha: document.getElementById("form_fecha").value,
    fechaLimite: document.getElementById("form_fechaLimite") ? document.getElementById("form_fechaLimite").value : "",
    expediente: document.getElementById("form_expediente") ? document.getElementById("form_expediente").value.trim() : "",
    estado: document.getElementById("form_estado").value,
    prioridad: document.getElementById("form_prioridad").value,
    complejidad: document.getElementById("form_complejidad").value,
    destacadoDirector: document.getElementById("form_destacadoDirector") 
      ? document.getElementById("form_destacadoDirector").checked 
      : false,
    solicitante: document.getElementById("form_solicitante").value.trim(),
    responsable: document.getElementById("form_responsable").value.trim(),
    dependencias: document.getElementById("form_dependencias").value.trim(),
    riesgos: document.getElementById("form_riesgos").value.trim(),
    proximoHito: document.getElementById("form_proximoHito").value.trim(),
    proximoPaso: document.getElementById("form_proximoPaso").value.trim(),
    tickets: document.getElementById("form_tickets") 
      ? document.getElementById("form_tickets").value.split(",").map(t => t.trim()).filter(Boolean) 
      : [],
    descripcion: document.getElementById("form_descripcion") ? document.getElementById("form_descripcion").value.trim() : ""
  };

  if (idExistente) {
    const index = proyectos.findIndex(p => p.id === idExistente || p.proyecto === idExistente);
    if (index !== -1) {
      datos.codigo = proyectos[index].codigo || (typeof obtenerCodigoId === 'function' ? obtenerCodigoId(proyectos[index], index) : 'REQ');
      proyectos[index] = { ...proyectos[index], ...datos };
      mostrarToast(`Iniciativa [${datos.codigo}] actualizada con éxito.`, "success");
    }
  } else {
    datos.id = generarId();
    datos.codigo = typeof generarNuevoCodigo === "function" ? generarNuevoCodigo() : `REQ-${proyectos.length + 1}`;
    datos.hitos = { relevamiento: false, funcional: false, desarrollo: false, testeo: false, produccion: false };
    proyectos.push(datos);
    mostrarToast(`Iniciativa agregada con éxito (${datos.codigo}).`, "success");
  }

  guardar();
  cerrarModalProyecto();
  renderPMO(true); // Forzar reconstrucción por si cambiaron áreas o tipos
  renderDashboard();
  renderPlanner();
}

function verProyecto(id) {
  abrirModalProyecto(id, true);
}

function editarProyecto(id) {
  if (typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    alert("Acceso denegado: Su rol de solo lectura no tiene permisos para editar iniciativas.");
    return;
  }
  abrirModalProyecto(id);
}

function eliminarProyecto(id) {
  if (typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    alert("Acceso denegado: Su rol de solo lectura no tiene permisos para eliminar iniciativas.");
    return;
  }
  const p = proyectos.find(item => item.id === id || item.proyecto === id || item.codigo === id);
  const nombre = p ? p.proyecto : "este proyecto";
  const projId = p ? p.id : id;

  if (confirm(`¿Estás seguro de que deseas eliminar "${nombre}"?`)) {
    proyectos = proyectos.filter(item => item.id !== id && item.proyecto !== id && item.codigo !== id);
    guardar();

    if (typeof window.API !== "undefined" && window.API.isAuthenticated() && window.API.hasRole(['admin', 'pmo'])) {
      window.API.Proyectos.delete(projId).catch(err => console.warn("Error eliminando en servidor:", err));
    }

    mostrarToast("Iniciativa eliminada.", "info");
    renderPMO(true);
    renderDashboard();
    renderPlanner();
  }
}

// Cerrar dropdown de estados al hacer clic afuera
if (typeof window !== "undefined") {
  window.addEventListener("click", function(e) {
    const wrapper = document.getElementById("multiselectEstadoWrapper");
    if (wrapper && !wrapper.contains(e.target)) {
      cerrarDropdownEstados();
    }
  });
}
