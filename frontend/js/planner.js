// js/planner.js - Seguimiento de Hitos y Fases Adaptadas por Tipo de Proyecto

let filtroPlannerTipo = "todos";

// Definición de las fases según la naturaleza del proyecto
function obtenerFasesPorTipo(tipo) {
  const t = (tipo || "").toLowerCase();

  // Caso: Cumplimiento Normativo / Oficios Judiciales / Auditorías (4 Fases)
  if (t.includes("cumplimiento") || t.includes("auditor") || t.includes("oficio") || t.includes("legal") || t.includes("requerimiento")) {
    return [
      { key: "relevamiento", label: "1. Recepción y Análisis de Alcance" },
      { key: "funcional", label: "2. Relevamiento de Evidencias / Logs" },
      { key: "desarrollo", label: "3. Elaboración de Informe Técnico" },
      { key: "produccion", label: "4. Elevación Formal / Respuesta" }
    ];
  }

  // Caso: Contrataciones y Licitaciones (4 Fases)
  if (t === "contratación" || t === "contratacion" || t === "licitación" || t === "licitacion") {
    return [
      { key: "relevamiento", label: "1. Especificaciones Técnicas (ET/TdR)" },
      { key: "funcional", label: "2. Dictamen / Informe Técnico" },
      { key: "desarrollo", label: "3. Proceso en curso / Evaluación" },
      { key: "produccion", label: "4. Adjudicación / Contrato" }
    ];
  }

  // Caso: Infraestructura (4 Fases)
  if (t === "infraestructura") {
    return [
      { key: "relevamiento", label: "1. Relevamiento técnico" },
      { key: "funcional", label: "2. Arquitectura y Seguridad" },
      { key: "desarrollo", label: "3. Aprovisionamiento (VMs/DNS)" },
      { key: "produccion", label: "4. Puesta en Operación" }
    ];
  }

  // Por defecto: Desarrollo de Software (5 Fases)
  return [
    { key: "relevamiento", label: "1. Relevamiento inicial" },
    { key: "funcional", label: "2. Documento Funcional" },
    { key: "desarrollo", label: "3. Desarrollo / Ejecución" },
    { key: "testeo", label: "4. Testeo / QoA" },
    { key: "produccion", label: "5. Producción / Entrega" }
  ];
}

function renderPlanner() {
  const contenedor = document.getElementById("planner");
  if (!contenedor) return;

  if (proyectos.length === 0) {
    contenedor.innerHTML = `
      <div class="card" style="text-align: center; padding: 40px;">
        <p class="text-muted">No hay proyectos para mostrar en el Planner.</p>
      </div>
    `;
    return;
  }

  // Filtrar según el selector del Planner
  const proyectosFiltrados = proyectos.filter(p => {
    const t = (p.tipo || "").toLowerCase();
    if (filtroPlannerTipo === "todos") return true;
    if (filtroPlannerTipo === "desarrollo") return t === "desarrollo";
    if (filtroPlannerTipo === "contrataciones") return t === "contratación" || t === "contratacion" || t === "licitación" || t === "licitacion";
    if (filtroPlannerTipo === "cumplimiento") return t.includes("cumplimiento") || t.includes("auditor") || t.includes("oficio") || t.includes("legal");
    if (filtroPlannerTipo === "infraestructura") return t === "infraestructura";
    return true;
  });

  let html = `
    <div class="card" style="margin-bottom: 20px;">
      <div class="card-header" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
        <div>
          <h2>Planner de Fases e Hitos (${proyectosFiltrados.length} iniciativas)</h2>
          <p class="text-muted">Fases dinámicas para Desarrollos, Contrataciones, Infraestructura y Cumplimiento Normativo / Auditorías.</p>
        </div>

        <!-- Filtro Rápido del Planner -->
        <div class="select-filters">
          <select onchange="cambiarFiltroPlannerTipo(this.value)">
            <option value="todos" ${filtroPlannerTipo === 'todos' ? 'selected' : ''}>Mostrar: Todos los Tipos</option>
            <option value="desarrollo" ${filtroPlannerTipo === 'desarrollo' ? 'selected' : ''}>💻 Solo Desarrollos (5 Fases)</option>
            <option value="cumplimiento" ${filtroPlannerTipo === 'cumplimiento' ? 'selected' : ''}>⚖️ Oficios y Auditorías (4 Fases)</option>
            <option value="contrataciones" ${filtroPlannerTipo === 'contrataciones' ? 'selected' : ''}>📑 Contrataciones y Licitaciones (4 Fases)</option>
            <option value="infraestructura" ${filtroPlannerTipo === 'infraestructura' ? 'selected' : ''}>☁️ Infraestructura (4 Fases)</option>
          </select>
        </div>
      </div>
    </div>

    <div class="planner-grid">
  `;

  proyectosFiltrados.forEach((p) => {
    const indexMaster = proyectos.findIndex(item => item.id === p.id || item.proyecto === p.proyecto);
    html += generarHtmlTarjetaKanban(p, indexMaster, false);
  });

  html += `</div>`;
  contenedor.innerHTML = html;
}

function generarHtmlTarjetaKanban(p, indexMaster, esModal = false) {
  const hitos = p.hitos || { relevamiento: false, funcional: false, desarrollo: false, testeo: false, produccion: false };
  const fases = obtenerFasesPorTipo(p.tipo);
  const extras = Array.isArray(hitos.extras) ? hitos.extras : [];
  const puedeEditar = typeof window.API === "undefined" || window.API.hasRole(['admin', 'pmo']);

  let completados = 0;
  fases.forEach(f => {
    if (hitos[f.key]) completados++;
  });
  extras.forEach(t => {
    if (t.done) completados++;
  });
  const totalItems = fases.length + extras.length;
  const porcentaje = totalItems > 0 ? Math.round((completados / totalItems) * 100) : 0;
  const compClass = (p.complejidad || '').toLowerCase().replace(/\s+/g, '-');
  const esCumplimiento = (p.tipo || '').toLowerCase().includes('cumplimiento') || (p.tipo || '').toLowerCase().includes('oficio');
  const codigo = p.codigo || (typeof obtenerCodigoId === 'function' ? obtenerCodigoId(p, indexMaster) : 'REQ');

  return `
    <div class="planner-card ${esCumplimiento ? 'card-cumplimiento' : ''} ${p.destacadoDirector ? 'planner-card-director' : ''}" id="${esModal ? 'modalPlannerCard' : 'plannerCard-' + indexMaster}">
      <div class="planner-card-header">
        <div>
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
            <span class="badge badge-id">${escapeHtml(codigo)}</span>
            ${p.destacadoDirector ? `<span class="badge badge-director-chip" title="Tema destacado para reunión con el Director">👔 Director</span>` : ''}
            <h3 class="planner-title" style="margin-bottom:0;">${escapeHtml(p.proyecto || 'Sin Nombre')}</h3>
          </div>
          ${p.expediente ? `<div style="font-size:11px; color:#1d4ed8; font-weight:600; margin-bottom:4px;">📁 ${escapeHtml(p.expediente)}</div>` : ''}
          <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 4px;">
            <span class="badge badge-tipo">${escapeHtml(p.tipo || 'General')}</span>
            <span class="badge badge-area ${typeof obtenerClaseArea === 'function' ? obtenerClaseArea(p.area) : ''}">${escapeHtml(p.area || 'General')}</span>
            <span class="badge badge-${(p.prioridad || 'media').toLowerCase()}">${escapeHtml(p.prioridad || 'Media')}</span>
            <span class="badge badge-comp-${compClass}">${escapeHtml(p.complejidad || '-')}</span>
            ${p.fechaLimite ? `<span class="badge badge-alta" style="background:#fee2e2; color:#b91c1c;">⏰ Vence: ${escapeHtml(p.fechaLimite)}</span>` : ''}
          </div>
        </div>
        <div class="planner-progress-tag">${porcentaje}%</div>
      </div>

      <div class="progress-bar-bg">
        <div class="progress-bar-fill" style="width: ${porcentaje}%;"></div>
      </div>

      <!-- Checklist de Fases Específicas -->
      <div class="planner-checklist">
        ${fases.map(f => `
          <label class="checkbox-item ${hitos[f.key] ? 'checked' : ''}">
            <input 
              type="checkbox" 
              ${hitos[f.key] ? 'checked' : ''} 
              ${!puedeEditar ? 'disabled' : ''}
              onchange="actualizarHito(${indexMaster}, '${f.key}', this.checked, ${esModal})"
            />
            <span class="custom-check"></span>
            <span>${f.label}</span>
          </label>
        `).join('')}
      </div>

      <!-- Checklist de Fases / Tareas Adicionales (Terceros / Externos) -->
      <div class="planner-extras-section">
        <div class="planner-extras-header">
          <span class="planner-extras-title">📌 Fases / Tareas Adicionales (${extras.filter(t => t.done).length}/${extras.length})</span>
          <button type="button" class="btn-add-ticket-trigger rbac-write" onclick="mostrarInputTareaExtra(${indexMaster}, ${esModal})" title="Agregar fase o dependencia de tercero">+ Fase / Tarea</button>
        </div>
        ${extras.length > 0 ? `
          <div class="planner-checklist planner-extras-list">
            ${extras.map(t => {
              const safeId = String(t.id).replace(/'/g, "\\'");
              const safeLabel = String(t.label || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
              return `
                <div class="extra-task-row">
                  <label class="checkbox-item ${t.done ? 'checked' : ''}" style="flex:1; margin:0;">
                    <input
                      type="checkbox"
                      ${t.done ? 'checked' : ''}
                      ${!puedeEditar ? 'disabled' : ''}
                      onchange="toggleTareaExtra(${indexMaster}, '${safeId}', this.checked, ${esModal})"
                    />
                    <span class="custom-check"></span>
                    <span>${safeLabel}</span>
                  </label>
                  <button type="button" class="btn-remove-extra rbac-write" title="Eliminar tarea adicional" onclick="eliminarTareaExtra(${indexMaster}, '${safeId}', ${esModal})">&times;</button>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div class="tickets-empty-text" style="font-size:11px; margin-bottom:4px;">Sin tareas adicionales registradas</div>`}
        <div class="planner-ticket-input-box" id="extraTaskInputBox-${esModal ? 'modal' : indexMaster}" style="display:none;">
          <input
            type="text"
            class="ticket-inline-input"
            placeholder="Ej: Aprobación ARSAT, Dictamen Legal..."
            id="extraTaskInput-${esModal ? 'modal' : indexMaster}"
            onkeydown="if(event.key === 'Enter'){ event.preventDefault(); guardarNuevaTareaExtra(${indexMaster}, ${esModal}); } if(event.key === 'Escape'){ ocultarInputTareaExtra(${indexMaster}, ${esModal}); }"
          />
          <button type="button" class="btn-ticket-confirm" title="Confirmar" onclick="guardarNuevaTareaExtra(${indexMaster}, ${esModal})">✓</button>
          <button type="button" class="btn-ticket-cancel" title="Cancelar" onclick="ocultarInputTareaExtra(${indexMaster}, ${esModal})">✕</button>
        </div>
      </div>

      <div class="planner-footer">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <small class="text-muted"><strong>Responsable:</strong> ${escapeHtml(p.responsable || 'No asignado')}</small>
          <small>${typeof renderBadgeEstado === 'function' ? renderBadgeEstado(p.estado) : `<span class="badge badge-estado">${escapeHtml(p.estado || '-')}</span>`}</small>
        </div>
        ${p.proveedorExterno ? `<small class="text-muted" style="display:block; margin-top:2px;">🏢 <strong>Proveedor Externo:</strong> ${escapeHtml(p.proveedorExterno)}</small>` : ''}
        ${p.proximoHito ? `<div class="next-step-box" style="border-left-color: #10b981;"><strong>Próximo Hito:</strong> ${escapeHtml(p.proximoHito)}</div>` : ''}
        ${p.proximoPaso ? `<div class="next-step-box"><strong>Próximo Paso:</strong> ${escapeHtml(p.proximoPaso)}</div>` : ''}
        ${p.descripcion ? `<div style="font-size:11px; color:var(--text-muted); background:var(--bg); border:1px solid var(--border); padding:6px 8px; border-radius:4px; margin-top:6px; white-space:pre-wrap; max-height:110px; overflow-y:auto;">📝 <strong>Notas / Alcance:</strong>\n${escapeHtml(p.descripcion)}</div>` : ''}

        <!-- Sección de Tickets de Sistemas / Ticketera -->
        <div class="planner-tickets-section">
          <div class="planner-tickets-header">
            <span class="planner-tickets-title">🎫 Tickets (${(Array.isArray(p.tickets) ? p.tickets : []).length})</span>
            <button type="button" class="btn-add-ticket-trigger rbac-write" onclick="mostrarInputTicket(${indexMaster}, ${esModal})" title="Vincular nuevo ticket">+ Ticket</button>
          </div>
          <div class="planner-tickets-list" id="ticketsList-${esModal ? 'modal' : indexMaster}">
            ${(Array.isArray(p.tickets) && p.tickets.length > 0)
              ? p.tickets.map((t, tIdx) => `
                  <span class="ticket-chip">
                    🎫 ${t}
                    <button type="button" class="btn-remove-ticket rbac-write" title="Quitar ticket" onclick="eliminarTicket(${indexMaster}, ${tIdx}, ${esModal})">&times;</button>
                  </span>
                `).join('')
              : '<span class="tickets-empty-text">Sin tickets vinculados</span>'
            }
          </div>
          <div class="planner-ticket-input-box" id="ticketInputBox-${esModal ? 'modal' : indexMaster}" style="display:none;">
            <input 
              type="text" 
              class="ticket-inline-input" 
              placeholder="N° o código (ej: #4820, GLPI-1045)..." 
              id="ticketInput-${esModal ? 'modal' : indexMaster}"
              onkeydown="if(event.key === 'Enter'){ event.preventDefault(); guardarNuevoTicket(${indexMaster}, ${esModal}); } if(event.key === 'Escape'){ ocultarInputTicket(${indexMaster}, ${esModal}); }"
            />
            <button type="button" class="btn-ticket-confirm" title="Confirmar" onclick="guardarNuevoTicket(${indexMaster}, ${esModal})">✓</button>
            <button type="button" class="btn-ticket-cancel" title="Cancelar" onclick="ocultarInputTicket(${indexMaster}, ${esModal})">✕</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function cambiarFiltroPlannerTipo(val) {
  filtroPlannerTipo = val;
  renderPlanner();
}

function actualizarHito(indexProyecto, fase, valor, desdeModal = false) {
  if (typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    if (typeof mostrarToast === "function") {
      mostrarToast("Modo solo lectura: No tienes permisos para modificar hitos.", "error");
    }
    renderPlanner();
    return;
  }
  if (indexProyecto === -1 || !proyectos[indexProyecto]) return;

  if (!proyectos[indexProyecto].hitos) {
    proyectos[indexProyecto].hitos = {
      relevamiento: false,
      funcional: false,
      desarrollo: false,
      testeo: false,
      produccion: false
    };
  }

  proyectos[indexProyecto].hitos[fase] = valor;
  guardar();

  // Si está abierto el modal de tarjeta, refrescarlo dinámicamente
  const modalOverlay = document.getElementById("modalTarjetaKanban");
  const modalCuerpo = document.getElementById("modalTarjetaCuerpo");
  if (modalOverlay && modalOverlay.classList.contains("activo") && modalCuerpo) {
    modalCuerpo.innerHTML = generarHtmlTarjetaKanban(proyectos[indexProyecto], indexProyecto, true);
  }

  renderPlanner();
  if (typeof renderDashboard === "function") renderDashboard();
}

// Gestión de Tickets en Tarjetas Kanban
function mostrarInputTicket(indexMaster, esModal) {
  const boxId = `ticketInputBox-${esModal ? 'modal' : indexMaster}`;
  const inputId = `ticketInput-${esModal ? 'modal' : indexMaster}`;
  const box = document.getElementById(boxId);
  const input = document.getElementById(inputId);
  if (box) box.style.display = "flex";
  if (input) {
    input.focus();
    input.select();
  }
}

function ocultarInputTicket(indexMaster, esModal) {
  const boxId = `ticketInputBox-${esModal ? 'modal' : indexMaster}`;
  const inputId = `ticketInput-${esModal ? 'modal' : indexMaster}`;
  const box = document.getElementById(boxId);
  const input = document.getElementById(inputId);
  if (box) box.style.display = "none";
  if (input) input.value = "";
}

function refrescarTarjeta(indexMaster, esModal) {
  if (esModal) {
    const modalCuerpo = document.getElementById("modalTarjetaCuerpo");
    if (modalCuerpo && proyectos[indexMaster]) {
      modalCuerpo.innerHTML = generarHtmlTarjetaKanban(proyectos[indexMaster], indexMaster, true);
    }
  }
  renderPlanner();
  if (typeof actualizarFilasPMO === "function") {
    actualizarFilasPMO();
  }
}

function guardarNuevoTicket(indexMaster, esModal) {
  if (typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    if (typeof mostrarToast === "function") {
      mostrarToast("Acceso denegado: Su rol es de solo lectura.", "error");
    }
    return;
  }
  if (indexMaster === -1 || !proyectos[indexMaster]) return;

  const inputId = `ticketInput-${esModal ? 'modal' : indexMaster}`;
  const input = document.getElementById(inputId);
  if (!input) return;

  const valor = input.value.trim();
  if (!valor) {
    ocultarInputTicket(indexMaster, esModal);
    return;
  }

  if (!Array.isArray(proyectos[indexMaster].tickets)) {
    proyectos[indexMaster].tickets = [];
  }

  const nuevos = valor.split(",").map(t => t.trim()).filter(Boolean);
  nuevos.forEach(t => {
    if (!proyectos[indexMaster].tickets.includes(t)) {
      proyectos[indexMaster].tickets.push(t);
    }
  });

  guardar();
  if (typeof mostrarToast === "function") {
    mostrarToast(`Ticket ${valor} vinculado a [${proyectos[indexMaster].codigo || 'REQ'}].`, "success");
  }
  refrescarTarjeta(indexMaster, esModal);
}

function eliminarTicket(indexMaster, ticketIndex, esModal) {
  if (typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    if (typeof mostrarToast === "function") {
      mostrarToast("Acceso denegado: Su rol es de solo lectura.", "error");
    }
    return;
  }
  if (indexMaster === -1 || !proyectos[indexMaster] || !Array.isArray(proyectos[indexMaster].tickets)) return;

  const ticketEliminado = proyectos[indexMaster].tickets[ticketIndex];
  proyectos[indexMaster].tickets.splice(ticketIndex, 1);

  guardar();
  if (typeof mostrarToast === "function") {
    mostrarToast(`Ticket ${ticketEliminado} eliminado.`, "info");
  }
  refrescarTarjeta(indexMaster, esModal);
}

// Gestión de Fases / Tareas Adicionales en Tarjetas Kanban
function mostrarInputTareaExtra(indexMaster, esModal) {
  if (typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    if (typeof mostrarToast === "function") {
      mostrarToast("Acceso denegado: Su rol es de solo lectura.", "error");
    }
    return;
  }
  const box = document.getElementById(`extraTaskInputBox-${esModal ? 'modal' : indexMaster}`);
  const input = document.getElementById(`extraTaskInput-${esModal ? 'modal' : indexMaster}`);
  if (box) box.style.display = "flex";
  if (input) {
    input.focus();
    input.select();
  }
}

function ocultarInputTareaExtra(indexMaster, esModal) {
  const box = document.getElementById(`extraTaskInputBox-${esModal ? 'modal' : indexMaster}`);
  const input = document.getElementById(`extraTaskInput-${esModal ? 'modal' : indexMaster}`);
  if (box) box.style.display = "none";
  if (input) input.value = "";
}

function guardarNuevaTareaExtra(indexMaster, esModal) {
  if (typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    if (typeof mostrarToast === "function") {
      mostrarToast("Acceso denegado: Su rol es de solo lectura.", "error");
    }
    return;
  }
  if (indexMaster === -1 || !proyectos[indexMaster]) return;

  const input = document.getElementById(`extraTaskInput-${esModal ? 'modal' : indexMaster}`);
  if (!input) return;

  const label = input.value.trim();
  if (!label) {
    ocultarInputTareaExtra(indexMaster, esModal);
    return;
  }

  if (!proyectos[indexMaster].hitos) {
    proyectos[indexMaster].hitos = { relevamiento: false, funcional: false, desarrollo: false, testeo: false, produccion: false };
  }
  if (!Array.isArray(proyectos[indexMaster].hitos.extras)) {
    proyectos[indexMaster].hitos.extras = [];
  }

  proyectos[indexMaster].hitos.extras.push({
    id: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label,
    done: false
  });

  guardar();
  if (typeof mostrarToast === "function") {
    mostrarToast(`Tarea "${label}" agregada a [${proyectos[indexMaster].codigo || 'REQ'}].`, "success");
  }
  refrescarTarjeta(indexMaster, esModal);
  if (typeof renderDashboard === "function") renderDashboard();
}

function toggleTareaExtra(indexMaster, extraId, valor, esModal) {
  if (typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    if (typeof mostrarToast === "function") {
      mostrarToast("Modo solo lectura: No tienes permisos para modificar tareas.", "error");
    }
    renderPlanner();
    return;
  }
  if (indexMaster === -1 || !proyectos[indexMaster] || !proyectos[indexMaster].hitos || !Array.isArray(proyectos[indexMaster].hitos.extras)) return;

  const tarea = proyectos[indexMaster].hitos.extras.find(t => String(t.id) === String(extraId));
  if (!tarea) return;

  tarea.done = Boolean(valor);
  guardar();
  refrescarTarjeta(indexMaster, esModal);
  if (typeof renderDashboard === "function") renderDashboard();
}

function eliminarTareaExtra(indexMaster, extraId, esModal) {
  if (typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    if (typeof mostrarToast === "function") {
      mostrarToast("Acceso denegado: Su rol es de solo lectura.", "error");
    }
    return;
  }
  if (indexMaster === -1 || !proyectos[indexMaster] || !proyectos[indexMaster].hitos || !Array.isArray(proyectos[indexMaster].hitos.extras)) return;

  const idx = proyectos[indexMaster].hitos.extras.findIndex(t => String(t.id) === String(extraId));
  if (idx === -1) return;

  const [eliminada] = proyectos[indexMaster].hitos.extras.splice(idx, 1);
  guardar();
  if (typeof mostrarToast === "function") {
    mostrarToast(`Tarea "${eliminada.label}" eliminada.`, "info");
  }
  refrescarTarjeta(indexMaster, esModal);
  if (typeof renderDashboard === "function") renderDashboard();
}
