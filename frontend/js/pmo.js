// js/pmo.js - Gestión de Tabla Maestra, Filtros, Ordenamiento y Tarjeta Kanban Modal

let filtroTexto = "";
let filtroTipo = "todos";
let filtroArea = "todas";
let filtrosEstados = null; // null = todos seleccionados, o Array con los estados seleccionados
let filtroPrioridad = "todas";
let filtroPlataforma = "todas";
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

function parsearPlataformas(texto) {
  if (!texto) return [];
  return String(texto)
    .split(",")
    .map(item => item.trim())
    .filter(Boolean);
}

function obtenerListaUnicaPorCampo(campo) {
  const mapa = new Map();
  (proyectos || []).forEach(p => {
    parsearPlataformas(p[campo]).forEach(val => {
      const clave = val.toLowerCase();
      if (!mapa.has(clave)) mapa.set(clave, val);
    });
  });
  return Array.from(mapa.values()).sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
}

function obtenerPlataformasUnicasGlobales() {
  return obtenerListaUnicaPorCampo("dependencias");
}

function obtenerProveedoresUnicosGlobales() {
  return obtenerListaUnicaPorCampo("proveedorExterno");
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
      (p.proveedorExterno || "").toLowerCase().includes(texto) ||
      (p.riesgos || "").toLowerCase().includes(texto) ||
      (p.expediente || "").toLowerCase().includes(texto) ||
      (p.descripcion || "").toLowerCase().includes(texto) ||
      (Array.isArray(p.tickets) && p.tickets.some(t => {
        const txt = typeof t === "string" ? t : (t && (t.titulo || t.texto || t.text || t.descripcion || t.id)) || "";
        return String(txt).toLowerCase().includes(texto);
      }));

    const tipoMatch = filtroTipo === "todos" || (p.tipo || "").toLowerCase() === filtroTipo.toLowerCase();
    const areaMatch = filtroArea === "todas" || (p.area || "").toLowerCase() === filtroArea.toLowerCase();
    const estadoMatch = filtrosEstados === null || 
      (Array.isArray(filtrosEstados) && filtrosEstados.some(e => e.toLowerCase() === (p.estado || "").toLowerCase()));
    const prioridadMatch = filtroPrioridad === "todas" || (p.prioridad || "").toLowerCase() === filtroPrioridad.toLowerCase();
    const plataformaMatch = filtroPlataforma === "todas" ||
      parsearPlataformas(p.dependencias).some(plat => plat.toLowerCase() === filtroPlataforma.toLowerCase());
    const plazoMatch = !filtroSoloConPlazo || Boolean(p.fechaLimite && p.fechaLimite.trim() !== "");
    const directorMatch = !filtroSoloDirector || Boolean(p.destacadoDirector);

    return textoMatch && tipoMatch && areaMatch && estadoMatch && prioridadMatch && plataformaMatch && plazoMatch && directorMatch;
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
        <td colspan="7" style="text-align:center; padding:40px 20px; color:var(--text-muted);">
          <span class="material-symbols-outlined" style="font-size:32px; display:block; margin-bottom:6px; opacity:0.7;">search_off</span>
          No se encontraron iniciativas con los filtros aplicados.
        </td>
      </tr>
    `;
  }

  return proyectosFiltrados.map((p, index) => {
    const esCumplimiento = (p.tipo || '').toLowerCase().includes('cumplimiento') || (p.tipo || '').toLowerCase().includes('oficio');
    const esDirector = Boolean(p.destacadoDirector);
    const codigo = p.codigo || (typeof obtenerCodigoId === 'function' ? obtenerCodigoId(p, index) : 'REQ');
    const rowHighlight = esDirector ? 'row-highlight-director' : (esCumplimiento ? 'row-highlight-normativo' : '');
    const idKey = (p.id || p.codigo || p.proyecto || '').replace(/'/g, "\\'");
    const prioLower = (p.prioridad || 'media').toLowerCase();
    const dotClass = prioLower === 'alta' ? 'dot-alta' : (prioLower === 'baja' ? 'dot-baja' : 'dot-media');
    const cantTickets = Array.isArray(p.tickets) ? p.tickets.length : 0;

    return `
      <tr class="${rowHighlight}">
        <td>
          <div class="pmo-id-cell">
            <button
              type="button"
              class="btn-star-ds ${esDirector ? 'active' : ''}"
              onclick="toggleDestacadoDirector('${idKey}')"
              title="${esDirector ? 'Destacado para reunión con el Director (haz clic para desmarcar)' : 'Marcar para reunión con el Director'}">
              <span class="material-symbols-outlined">star</span>
            </button>
            <span class="badge-mono-code">${codigo}</span>
          </div>
        </td>
        <td>
          <div class="pmo-init-title" title="${escapeHtml(p.proyecto || '')}">${escapeHtml(p.proyecto || 'Sin Nombre')}</div>
          <div class="pmo-init-meta">
            <span class="badge-area-pill ${typeof obtenerClaseArea === 'function' ? obtenerClaseArea(p.area) : ''}">
              <span class="material-symbols-outlined">apartment</span>
              <span>${escapeHtml(p.area || 'General')}</span>
            </span>
            ${p.expediente ? `<span class="pmo-meta-sep">•</span><span class="pmo-meta-exp">${escapeHtml(p.expediente)}</span>` : ''}
            ${p.fechaLimite ? `<span class="pmo-meta-sep">•</span>${calcularBadgePlazo(p.fechaLimite)}` : ''}
            ${p.riesgos ? `<span class="pmo-meta-indicator is-risk" title="Riesgo: ${escapeHtml(p.riesgos)}"><span class="material-symbols-outlined">warning</span></span>` : ''}
            ${cantTickets > 0 ? `<span class="pmo-meta-indicator" title="${cantTickets} ticket(s) vinculados"><span class="material-symbols-outlined">confirmation_number</span>${cantTickets}</span>` : ''}
            ${p.origen === 'planner' ? `<span class="pmo-meta-indicator is-planner" title="Sincronizado desde Microsoft Planner"><span class="material-symbols-outlined">view_kanban</span>Planner</span>` : ''}
            ${(p.gantt && Array.isArray(p.gantt.items) && p.gantt.items.length > 0) ? `<button type="button" class="pmo-meta-indicator is-gantt" onclick="abrirGanttProyecto('${idKey}')" title="Ver cronograma Gantt (${p.gantt.items.length} ítems)"><span class="material-symbols-outlined">view_timeline</span>Gantt</button>` : ''}
          </div>
        </td>
        <td><span class="badge badge-tipo">${escapeHtml(p.tipo || 'General')}</span></td>
        <td>${typeof renderBadgeEstado === 'function' ? renderBadgeEstado(p.estado) : `<span class="badge badge-estado">${escapeHtml(p.estado || '-')}</span>`}</td>
        <td>
          <span class="pmo-priority-wrap">
            <span class="pmo-priority-dot ${dotClass}"></span>
            <span>${escapeHtml(p.prioridad || 'Media')}</span>
          </span>
        </td>
        <td>
          <div class="pmo-resp-name" title="${escapeHtml(p.responsable || '')}">${escapeHtml(p.responsable || '-')}</div>
          ${p.proximoHito ? `<div class="pmo-resp-hito" title="${escapeHtml(p.proximoHito)}">🎯 ${escapeHtml(p.proximoHito)}</div>` : ''}
        </td>
        <td style="text-align:right;">
          <div class="pmo-actions-grid">
            <div class="pmo-actions-row">
              <button type="button" class="pmo-row-action-btn" title="Observar detalle completo (Solo lectura)" onclick="verProyecto('${idKey}')">
                <span class="material-symbols-outlined">visibility</span>
              </button>
              <button type="button" class="pmo-row-action-btn" title="Tarjeta Kanban / Hitos" onclick="abrirModalTarjetaKanban('${idKey}')">
                <span class="material-symbols-outlined">view_kanban</span>
              </button>
            </div>
            <div class="pmo-actions-row rbac-write">
              <button type="button" class="pmo-row-action-btn" title="Editar iniciativa" onclick="editarProyecto('${idKey}')">
                <span class="material-symbols-outlined">edit</span>
              </button>
              <button type="button" class="pmo-row-action-btn is-danger" title="Eliminar iniciativa" onclick="eliminarProyecto('${idKey}')">
                <span class="material-symbols-outlined">delete</span>
              </button>
            </div>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// Paginación y Filtrado - Helpers
const ESTADOS_CANONICOS = [
  "Backlog",
  "Relevamiento",
  "En Licitación",
  "En Desarrollo",
  "En Testing",
  "Homologación",
  "Listo p/ Prod.",
  "Entregado",
  "En Producción"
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
    filtroPlataforma !== "todas" ||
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

  btn.classList.toggle("active", filtroSoloConPlazo);
  btn.innerHTML = `<span class="material-symbols-outlined">event_upcoming</span><span>${filtroSoloConPlazo ? 'Con Plazo' : 'Solo con Plazo'}</span>${conteoConPlazo > 0 ? `<span class="pill-count">${conteoConPlazo}</span>` : ''}`;
  btn.title = filtroSoloConPlazo
    ? "Filtro activo: mostrando solo iniciativas con plazo (haz clic para desactivar)"
    : "Filtrar para ver únicamente iniciativas con plazo o fecha de vencimiento fijada";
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

  btn.classList.toggle("active", filtroSoloDirector);
  btn.innerHTML = `<span class="material-symbols-outlined">star</span><span>Temas Director</span>${conteoDirector > 0 ? `<span class="pill-count">${conteoDirector}</span>` : ''}`;
  btn.title = filtroSoloDirector
    ? "Filtro activo: mostrando solo iniciativas para el Director (haz clic para desactivar)"
    : "Filtrar para ver únicamente iniciativas marcadas para tratar con el Director";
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
  filtroPlataforma = "todas";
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
    <div class="pmo-wrapper">
      <!-- 1. Encabezado de Sección -->
      <div class="pmo-section-header">
        <div>
          <h2>Matriz PMO de Proyectos (${proyectos.length} Iniciativas)</h2>
          <p>Cartera integral: Desarrollos, Contrataciones, Infraestructura y Oficios / Auditorías.</p>
        </div>
        <button class="btn btn-primary rbac-write" style="display:inline-flex; align-items:center; gap:6px;" onclick="abrirModalProyecto()">
          <span class="material-symbols-outlined" style="font-size:18px;">add</span>
          <span>Nuevo Proyecto / Solicitud</span>
        </button>
      </div>

      <!-- 2. Barra de Filtros Modular en 2 Líneas -->
      <div class="pmo-filters-panel">
        <div class="pmo-filters-row-1">
          <div class="pmo-search-wrap">
            <span class="material-symbols-outlined">search</span>
            <input
              type="text"
              id="pmoSearchInput"
              placeholder="Buscar por ID, nombre, área, expediente, solicitante..."
              value="${filtroTexto}"
              oninput="filtrarPMO(event)"
            />
          </div>

          <select onchange="cambiarFiltroArea(this.value)" aria-label="Filtrar por Área">
            <option value="todas" ${filtroArea === 'todas' ? 'selected' : ''}>Área: Todas</option>
            ${areasUnicas.map(a => `<option value="${a}" ${filtroArea.toLowerCase() === a.toLowerCase() ? 'selected' : ''}>${a}</option>`).join('')}
          </select>

          <select onchange="cambiarFiltroTipo(this.value)" aria-label="Filtrar por Tipo">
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
              <span class="material-symbols-outlined multiselect-arrow">expand_more</span>
            </button>

            <div class="multiselect-menu" id="multiselectEstadoMenu" onclick="event.stopPropagation()">
              <div class="multiselect-header-actions">
                <button type="button" class="btn-ms-action" onclick="seleccionarTodosEstados(true)">Todos</button>
                <span class="ms-divider">|</span>
                <button type="button" class="btn-ms-action" onclick="seleccionarTodosEstados(false)">Ninguno</button>
                <span class="ms-divider">|</span>
                <button type="button" class="btn-ms-action btn-ms-highlight" onclick="excluirFinalizadosEstados()" title="Ocultar iniciativas finalizadas y ver solo activas">
                  Sin Finalizados
                </button>
              </div>
              <div class="multiselect-items-list" id="multiselectEstadoList">
                ${itemsDropdownHtml}
              </div>
            </div>
          </div>

          <select onchange="cambiarFiltroPrioridad(this.value)" aria-label="Filtrar por Prioridad">
            <option value="todas" ${filtroPrioridad === 'todas' ? 'selected' : ''}>Prioridad</option>
            <option value="alta" ${filtroPrioridad === 'alta' ? 'selected' : ''}>Alta</option>
            <option value="media" ${filtroPrioridad === 'media' ? 'selected' : ''}>Media</option>
            <option value="baja" ${filtroPrioridad === 'baja' ? 'selected' : ''}>Baja</option>
          </select>

          <select onchange="cambiarFiltroPlataforma(this.value)" aria-label="Filtrar por Plataforma / Sistema">
            <option value="todas" ${filtroPlataforma === 'todas' ? 'selected' : ''}>Plataforma: Todas</option>
            ${obtenerPlataformasUnicasGlobales().map(plat => `<option value="${plat.replace(/"/g, '&quot;')}" ${filtroPlataforma.toLowerCase() === plat.toLowerCase() ? 'selected' : ''}>${plat}</option>`).join('')}
          </select>
        </div>

        <div class="pmo-filters-row-2">
          <div class="pmo-focus-pills">
            <span class="pmo-focus-label">Foco rápido:</span>
            <button
              type="button"
              id="pmoBtnTogglePlazo"
              class="btn-focus-pill ${filtroSoloConPlazo ? 'active' : ''}"
              onclick="toggleFiltroSoloConPlazo()"
              title="${filtroSoloConPlazo ? 'Filtro activo: mostrando solo iniciativas con plazo (haz clic para desactivar)' : 'Filtrar para ver únicamente iniciativas con plazo o fecha de vencimiento fijada'}">
              <span class="material-symbols-outlined">event_upcoming</span>
              <span>${filtroSoloConPlazo ? 'Con Plazo' : 'Solo con Plazo'}</span>
              ${conteoConPlazo > 0 ? `<span class="pill-count">${conteoConPlazo}</span>` : ''}
            </button>

            <button
              type="button"
              id="pmoBtnToggleDirector"
              class="btn-focus-pill ${filtroSoloDirector ? 'active' : ''}"
              onclick="toggleFiltroSoloDirector()"
              title="${filtroSoloDirector ? 'Filtro activo: mostrando solo iniciativas para el Director (haz clic para desactivar)' : 'Filtrar para ver únicamente iniciativas marcadas para tratar con el Director'}">
              <span class="material-symbols-outlined">star</span>
              <span>Temas Director</span>
              ${conteoDirector > 0 ? `<span class="pill-count">${conteoDirector}</span>` : ''}
            </button>
          </div>

          <button
            type="button"
            id="pmoBtnClearFilters"
            class="btn-clear-filters ${hayFiltros ? 'active-filters' : ''}"
            onclick="limpiarFiltrosPMO()"
            title="Limpiar y restablecer todos los filtros aplicados">
            <span class="material-symbols-outlined" style="font-size:15px;">filter_alt_off</span>
            <span>Limpiar Filtros</span>
          </button>
        </div>
      </div>

      <!-- 3. Tabla Ejecutiva de 7 Columnas -->
      <div class="pmo-table-card">
        <div class="pmo-table-scroll">
          <table class="pmo-exec-table" id="pmoTable">
            <thead>
              <tr>
                <th style="width:10%;" class="th-sortable ${columnaOrden === 'id' ? 'sorted-' + direccionOrden : ''}" data-col="id" onclick="ordenarPMO('id')" title="Ordenar por ID">
                  ID y Foco <span class="sort-icon">${obtenerIconoOrden('id')}</span>
                </th>
                <th style="width:31%;" class="th-sortable ${columnaOrden === 'proyecto' ? 'sorted-' + direccionOrden : ''}" data-col="proyecto" onclick="ordenarPMO('proyecto')" title="Ordenar por Iniciativa">
                  Iniciativa <span class="sort-icon">${obtenerIconoOrden('proyecto')}</span>
                </th>
                <th style="width:14%;" class="th-sortable ${columnaOrden === 'tipo' ? 'sorted-' + direccionOrden : ''}" data-col="tipo" onclick="ordenarPMO('tipo')" title="Ordenar por Tipo">
                  Tipo <span class="sort-icon">${obtenerIconoOrden('tipo')}</span>
                </th>
                <th style="width:16%;">Estado</th>
                <th style="width:8%;" class="th-sortable ${columnaOrden === 'prioridad' ? 'sorted-' + direccionOrden : ''}" data-col="prioridad" onclick="ordenarPMO('prioridad')" title="Ordenar por Prioridad">
                  Prioridad <span class="sort-icon">${obtenerIconoOrden('prioridad')}</span>
                </th>
                <th style="width:14%;">Responsable &amp; Hito</th>
                <th style="width:7%; text-align:right;">Acciones</th>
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

function cambiarFiltroPlataforma(val) {
  filtroPlataforma = val;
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

function sincronizarDirectorPillUI(activo, soloLectura) {
  const pill = document.getElementById("btnDirectorPill");
  const chk = document.getElementById("form_destacadoDirector");
  if (chk) chk.checked = Boolean(activo);
  if (pill) {
    pill.classList.toggle("active", Boolean(activo));
    pill.setAttribute("aria-pressed", String(Boolean(activo)));
    pill.disabled = Boolean(soloLectura);
  }
}

function toggleDirectorPillModal() {
  const form = document.getElementById("formProyecto");
  if (form && form.dataset.readonly === "true") return;
  const chk = document.getElementById("form_destacadoDirector");
  const nuevo = !(chk && chk.checked);
  sincronizarDirectorPillUI(nuevo, false);
}

function renderizarTicketsPreviewModal(ticketsArr) {
  const preview = document.getElementById("formTicketsPreview");
  if (!preview) return;
  const lista = Array.isArray(ticketsArr) ? ticketsArr : [];
  if (lista.length === 0) {
    preview.innerHTML = `<span class="text-muted" style="font-size:12px;">Sin tickets vinculados</span>`;
    return;
  }
  preview.innerHTML = lista.map(t => `
    <span class="ficha-ticket-pill">
      <span class="material-symbols-outlined">confirmation_number</span>
      <span>${t}</span>
    </span>
  `).join('');
}

const CHIP_FIELDS_CONFIG = {
  plataformas: {
    items: [],
    chipsId: "formDependenciasChips",
    hiddenId: "form_dependencias",
    wrapId: "formDependenciasInputWrap",
    adderId: "formDependenciasAdder",
    chipClass: "ficha-platform-chip",
    emptyText: "Sin plataformas vinculadas",
    removeTitle: "Quitar plataforma",
    getSugerencias: obtenerPlataformasUnicasGlobales
  },
  proveedores: {
    items: [],
    chipsId: "formProveedoresChips",
    hiddenId: "form_proveedorExterno",
    wrapId: "formProveedoresInputWrap",
    adderId: "formProveedoresAdder",
    chipClass: "ficha-platform-chip ficha-provider-chip",
    emptyText: "Sin proveedor externo",
    removeTitle: "Quitar proveedor",
    getSugerencias: obtenerProveedoresUnicosGlobales
  }
};

function renderizarChipsCampoModal(tipoCampo, soloLectura) {
  const cfg = CHIP_FIELDS_CONFIG[tipoCampo];
  if (!cfg) return;
  const chipsContainer = document.getElementById(cfg.chipsId);
  const hiddenInput = document.getElementById(cfg.hiddenId);
  const inputWrap = document.getElementById(cfg.wrapId);
  if (hiddenInput) hiddenInput.value = cfg.items.join(", ");
  if (inputWrap) inputWrap.style.display = soloLectura ? "none" : "flex";
  if (!chipsContainer) return;

  if (cfg.items.length === 0) {
    chipsContainer.innerHTML = `<span class="text-muted" style="font-size:12px;">${cfg.emptyText}</span>`;
    return;
  }

  chipsContainer.innerHTML = cfg.items.map((val, idx) => {
    const safeVal = val.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return `
      <span class="${cfg.chipClass}">
        <span>${safeVal}</span>
        ${!soloLectura ? `<button type="button" class="btn-remove-chip" onclick="eliminarChipModal('${tipoCampo}', ${idx})" title="${cfg.removeTitle}">&times;</button>` : ''}
      </span>
    `;
  }).join("");
}

function agregarChipsTextoModal(tipoCampo, texto) {
  const cfg = CHIP_FIELDS_CONFIG[tipoCampo];
  if (!cfg) return;
  const nuevas = parsearPlataformas(texto);
  if (nuevas.length === 0) return;
  nuevas.forEach(item => {
    if (!cfg.items.some(p => p.toLowerCase() === item.toLowerCase())) {
      cfg.items.push(item);
    }
  });
  const form = document.getElementById("formProyecto");
  const soloLectura = form && form.dataset.readonly === "true";
  renderizarChipsCampoModal(tipoCampo, soloLectura);
}

function agregarChipDesdeInputModal(tipoCampo) {
  const cfg = CHIP_FIELDS_CONFIG[tipoCampo];
  if (!cfg) return;
  const adder = document.getElementById(cfg.adderId);
  if (!adder) return;
  const val = adder.value.trim();
  if (!val) return;
  agregarChipsTextoModal(tipoCampo, val);
  adder.value = "";
  adder.focus();
}

function manejarTeclaChipModal(e, tipoCampo) {
  if (e.key === "Enter" || e.key === ",") {
    e.preventDefault();
    agregarChipDesdeInputModal(tipoCampo);
  }
}

function manejarCambioChipDatalist(inputEl, tipoCampo) {
  const cfg = CHIP_FIELDS_CONFIG[tipoCampo];
  if (!cfg || !inputEl) return;
  const val = inputEl.value.trim();
  if (!val) return;
  const existentes = cfg.getSugerencias();
  if (existentes.some(p => p.toLowerCase() === val.toLowerCase())) {
    agregarChipsTextoModal(tipoCampo, val);
    inputEl.value = "";
  }
}

function eliminarChipModal(tipoCampo, idx) {
  const cfg = CHIP_FIELDS_CONFIG[tipoCampo];
  if (!cfg) return;
  cfg.items.splice(idx, 1);
  const form = document.getElementById("formProyecto");
  const soloLectura = form && form.dataset.readonly === "true";
  renderizarChipsCampoModal(tipoCampo, soloLectura);
}

function aplicarModoFichaModal(soloLectura) {
  const form = document.getElementById("formProyecto");
  if (!form) return;
  form.dataset.readonly = soloLectura ? "true" : "false";

  form.querySelectorAll("input, select, textarea").forEach(el => {
    if (el.type === "hidden") return;
    el.disabled = soloLectura;
  });

  renderizarChipsCampoModal("plataformas", soloLectura);
  renderizarChipsCampoModal("proveedores", soloLectura);

  const modoBadge = document.getElementById("modalProyectoModoBadge");
  if (modoBadge) {
    modoBadge.textContent = soloLectura ? "Solo Lectura" : "Modo Edición";
    modoBadge.classList.toggle("is-editing", !soloLectura);
  }

  const ticketsInput = document.getElementById("form_tickets");
  const ticketsPreview = document.getElementById("formTicketsPreview");
  if (ticketsInput) ticketsInput.style.display = soloLectura ? "none" : "";
  if (ticketsPreview) ticketsPreview.style.display = soloLectura ? "flex" : "none";

  const btnGuardar = document.getElementById("btnGuardarModalProyecto");
  const btnCancelar = document.getElementById("btnCancelarModalProyecto");
  const btnEditar = document.getElementById("btnPasarAEditarProyecto");
  const hint = document.getElementById("modalProyectoHint");
  const puedeEditar = typeof window.API === "undefined" || window.API.hasRole(['admin', 'pmo']);

  if (btnGuardar) btnGuardar.style.display = soloLectura ? "none" : "";
  if (btnCancelar) btnCancelar.textContent = soloLectura ? "Cerrar" : "Cancelar";
  if (btnEditar) btnEditar.style.display = (soloLectura && puedeEditar) ? "" : "none";
  if (hint) {
    hint.textContent = soloLectura
      ? (puedeEditar ? "Vista de solo lectura • Haz clic en Editar Iniciativa para modificar" : "Vista de solo lectura")
      : "Editando ficha • Los cambios se guardarán en la Matriz PMO";
  }

  const chk = document.getElementById("form_destacadoDirector");
  sincronizarDirectorPillUI(chk ? chk.checked : false, soloLectura);
}

function habilitarEdicionDesdeDetalle() {
  if (typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    alert("Acceso denegado: Su rol de solo lectura no tiene permisos para editar.");
    return;
  }
  aplicarModoFichaModal(false);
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
  document.getElementById("modalProyectoId").value = "";
  document.getElementById("modalProyectoTitulo").innerText = "Nueva Iniciativa / Requerimiento";
  const codBadge = document.getElementById("modalProyectoCodigoBadge");
  const areaBadge = document.getElementById("modalProyectoAreaBadge");
  const areaTxt = document.getElementById("modalProyectoAreaTexto");
  if (codBadge) codBadge.textContent = "NUEVO";
  if (areaBadge) {
    areaBadge.style.display = "none";
    areaBadge.className = "badge-area-pill";
  }

  const datalistAreas = document.getElementById("listaAreasSugeridas");
  if (datalistAreas && Array.isArray(proyectos)) {
    const areasUnicas = [...new Set(proyectos.map(item => (item.area || "").trim()).filter(Boolean))].sort();
    datalistAreas.innerHTML = areasUnicas.map(a => `<option value="${a.replace(/"/g, '&quot;')}"></option>`).join("");
  }
  const datalistPlataformas = document.getElementById("listaPlataformasSugeridas");
  if (datalistPlataformas) {
    datalistPlataformas.innerHTML = obtenerPlataformasUnicasGlobales()
      .map(plat => `<option value="${plat.replace(/"/g, '&quot;')}"></option>`)
      .join("");
  }
  const datalistProveedores = document.getElementById("listaProveedoresSugeridos");
  if (datalistProveedores) {
    datalistProveedores.innerHTML = obtenerProveedoresUnicosGlobales()
      .map(prov => `<option value="${prov.replace(/"/g, '&quot;')}"></option>`)
      .join("");
  }
  CHIP_FIELDS_CONFIG.plataformas.items = [];
  CHIP_FIELDS_CONFIG.proveedores.items = [];
  if (document.getElementById("formDependenciasAdder")) document.getElementById("formDependenciasAdder").value = "";
  if (document.getElementById("formProveedoresAdder")) document.getElementById("formProveedoresAdder").value = "";
  renderizarChipsCampoModal("plataformas", soloLectura);
  renderizarChipsCampoModal("proveedores", soloLectura);

  if (document.getElementById("form_tickets")) document.getElementById("form_tickets").value = "";
  renderizarTicketsPreviewModal([]);
  sincronizarDirectorPillUI(false, soloLectura);

  if (proyectoId) {
    const p = proyectos.find(item => (item.id === proyectoId || item.proyecto === proyectoId || item.codigo === proyectoId));
    if (p) {
      document.getElementById("modalProyectoTitulo").innerText = p.proyecto || `Iniciativa [${p.codigo || 'REQ'}]`;
      if (codBadge) codBadge.textContent = p.codigo || "REQ";
      if (areaBadge && areaTxt && p.area) {
        areaTxt.textContent = p.area;
        areaBadge.className = `badge-area-pill ${typeof obtenerClaseArea === 'function' ? obtenerClaseArea(p.area) : ''}`;
        areaBadge.style.display = "inline-flex";
      }
      document.getElementById("modalProyectoId").value = p.id || p.proyecto;
      document.getElementById("form_nombre").value = p.proyecto || "";
      document.getElementById("form_tipo").value = p.tipo || "Desarrollo";
      document.getElementById("form_area").value = p.area || "";
      document.getElementById("form_fecha").value = p.fecha || "";
      if (document.getElementById("form_fechaLimite")) document.getElementById("form_fechaLimite").value = p.fechaLimite || "";
      if (document.getElementById("form_expediente")) document.getElementById("form_expediente").value = p.expediente || "";
      document.getElementById("form_estado").value = (typeof normalizarEstado === "function" ? normalizarEstado(p.estado) : p.estado) || "Relevamiento";
      document.getElementById("form_prioridad").value = p.prioridad || "Media";
      document.getElementById("form_complejidad").value = p.complejidad || "Media";
      sincronizarDirectorPillUI(Boolean(p.destacadoDirector), soloLectura);
      document.getElementById("form_solicitante").value = p.solicitante || "";
      document.getElementById("form_responsable").value = p.responsable || "";
      CHIP_FIELDS_CONFIG.plataformas.items = parsearPlataformas(p.dependencias);
      CHIP_FIELDS_CONFIG.proveedores.items = parsearPlataformas(p.proveedorExterno);
      renderizarChipsCampoModal("plataformas", soloLectura);
      renderizarChipsCampoModal("proveedores", soloLectura);
      document.getElementById("form_riesgos").value = p.riesgos || "";
      document.getElementById("form_proximoHito").value = p.proximoHito || "";
      if (document.getElementById("form_proximoPaso")) document.getElementById("form_proximoPaso").value = p.proximoPaso || "";
      const ticketsArr = Array.isArray(p.tickets) ? p.tickets : (p.tickets ? String(p.tickets).split(",").map(t => t.trim()).filter(Boolean) : []);
      if (document.getElementById("form_tickets")) {
        document.getElementById("form_tickets").value = ticketsArr.join(", ");
      }
      renderizarTicketsPreviewModal(ticketsArr);
      if (document.getElementById("form_descripcion")) document.getElementById("form_descripcion").value = p.descripcion || "";
    }
  }

  aplicarModoFichaModal(soloLectura);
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

  // Si el usuario escribió una plataforma o proveedor y no apretó Enter antes de guardar, incorporarlo automáticamente
  ["plataformas", "proveedores"].forEach(tipoCampo => {
    const cfg = CHIP_FIELDS_CONFIG[tipoCampo];
    const adderEl = document.getElementById(cfg.adderId);
    if (adderEl && adderEl.value.trim()) {
      agregarChipsTextoModal(tipoCampo, adderEl.value);
      adderEl.value = "";
    }
  });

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
    proveedorExterno: document.getElementById("form_proveedorExterno") ? document.getElementById("form_proveedorExterno").value.trim() : "",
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
      if (proyectos[index].estado !== datos.estado) {
        datos.estadoManual = true;
      }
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
  if (typeof renderEspacial === "function") {
    const espSec = document.getElementById("espacial");
    if (espSec && espSec.style.display !== "none") renderEspacial();
  }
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
    if (typeof renderEspacial === "function") {
      const espSec = document.getElementById("espacial");
      if (espSec && espSec.style.display !== "none") renderEspacial();
    }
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
