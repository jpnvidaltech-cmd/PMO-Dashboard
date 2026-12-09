// frontend/js/espacial.js - Matriz Espacial (Constelación Planetaria Ministerio -> Secretarías -> Plataformas -> Proyectos)

const SPATIAL_TONE_HEX = {
  "area-tone-gold": "#f59e0b",
  "area-tone-blue": "#3b82f6",
  "area-tone-emerald": "#10b981",
  "area-tone-purple": "#a855f7",
  "area-tone-rose": "#f43f5e",
  "area-tone-cyan": "#06b6d4",
  "area-tone-amber": "#f59e0b",
  "area-tone-teal": "#14b8a6",
  "area-tone-slate": "#64748b"
};

let spatialState = {
  selectedSecId: null,
  selectedPlatId: null,
  selectedProjKey: null,
  filterMode: "todas", // "todas" | "criticas" | "riesgo" | "dependencias"
  searchQuery: "",
  zoom: 1
};

function normalizarClaveEspacial(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "general";
}

function obtenerColorAreaEspacial(area) {
  const cls = typeof obtenerClaseArea === "function" ? obtenerClaseArea(area) : "area-tone-blue";
  return SPATIAL_TONE_HEX[cls] || "#3b82f6";
}

function obtenerSiglaAreaEspacial(nombre) {
  const clean = String(nombre || "GRL").trim();
  const words = clean.split(/\s+/).filter(w => !["de", "del", "la", "y", "secretaria", "secretaría"].includes(w.toLowerCase()));
  if (words.length >= 2) {
    return (words[0][0] + words[1][0] + (words[2]?.[0] || "")).toUpperCase();
  }
  return clean.slice(0, 3).toUpperCase();
}

function esProyectoCriticoEspacial(p) {
  const pr = (p.prioridad || "").toLowerCase();
  return pr.includes("alta") || pr.includes("crít") || pr.includes("crit");
}

function esProyectoRiesgoEspacial(p) {
  const est = (p.estado || "").toLowerCase();
  const hasRiskText = Boolean(p.riesgos && p.riesgos.trim() && p.riesgos.trim().toLowerCase() !== "ninguno.");
  const vencido = Boolean(p.fechaLimite && new Date(p.fechaLimite) < new Date() && !est.includes("producción") && !est.includes("finaliz"));
  return est.includes("riesgo") || est.includes("bloque") || vencido || (hasRiskText && esProyectoCriticoEspacial(p));
}

function colorPrioridadEspacial(prioridad) {
  const pr = (prioridad || "").toLowerCase();
  if (pr.includes("crít") || pr.includes("crit") || pr.includes("alta")) return "#f87171";
  if (pr.includes("media")) return "#fbbf24";
  return "#4ade80";
}

function proyectoCoincideFiltroEspacial(p) {
  const q = spatialState.searchQuery.trim().toLowerCase();
  if (q) {
    const haystack = [
      p.codigo,
      p.proyecto,
      p.area,
      p.dependencias,
      p.responsable,
      p.estado
    ].join(" ").toLowerCase();
    if (!haystack.includes(q)) return false;
  }

  if (spatialState.filterMode === "criticas") return esProyectoCriticoEspacial(p);
  if (spatialState.filterMode === "riesgo") return esProyectoRiesgoEspacial(p);
  if (spatialState.filterMode === "dependencias") {
    const plats = typeof parsearPlataformas === "function" ? parsearPlataformas(p.dependencias) : [];
    return plats.length > 1;
  }
  return true;
}

/**
 * Agrupa dinámicamente proyectos reales en: Ministerio -> Secretarías (area) -> Plataformas (dependencias) -> Proyectos
 */
function construirArbolEspacial() {
  const listaFiltrada = (Array.isArray(proyectos) ? proyectos : []).filter(proyectoCoincideFiltroEspacial);
  const secMap = new Map();

  listaFiltrada.forEach((p, idx) => {
    const secNombre = (p.area || "General").trim() || "General";
    const secId = normalizarClaveEspacial(secNombre);

    if (!secMap.has(secId)) {
      secMap.set(secId, {
        id: secId,
        nombre: secNombre,
        sigla: obtenerSiglaAreaEspacial(secNombre),
        colorHex: obtenerColorAreaEspacial(secNombre),
        proyectosSet: new Map(),
        plataformasMap: new Map(),
        linksPlataformas: []
      });
    }

    const sec = secMap.get(secId);
    const idKey = String(p.id || p.codigo || p.proyecto || `proj-${idx}`);
    sec.proyectosSet.set(idKey, { p, idKey });

    const platsRaw = typeof parsearPlataformas === "function" ? parsearPlataformas(p.dependencias) : [];
    const plats = platsRaw.length > 0 ? platsRaw : ["Generales / Sin plataforma"];

    const platIdsDeEsteProyecto = [];
    plats.forEach(platNombre => {
      const platId = `${secId}__${normalizarClaveEspacial(platNombre)}`;
      platIdsDeEsteProyecto.push(platId);
      if (!sec.plataformasMap.has(platId)) {
        sec.plataformasMap.set(platId, {
          id: platId,
          nombre: platNombre,
          colorHex: sec.colorHex,
          proyectos: []
        });
      }
      sec.plataformasMap.get(platId).proyectos.push({ p, idKey });
    });

    // Registrar cruces reales entre plataformas si el proyecto toca más de una
    if (platIdsDeEsteProyecto.length > 1) {
      for (let i = 0; i < platIdsDeEsteProyecto.length - 1; i++) {
        sec.linksPlataformas.push([platIdsDeEsteProyecto[i], platIdsDeEsteProyecto[i + 1]]);
      }
    }
  });

  const secretarias = Array.from(secMap.values()).map(sec => {
    const projs = Array.from(sec.proyectosSet.values()).map(x => x.p);
    const plataformas = Array.from(sec.plataformasMap.values()).sort((a, b) => b.proyectos.length - a.proyectos.length);
    const criticos = projs.filter(esProyectoCriticoEspacial).length;
    const riesgos = projs.filter(esProyectoRiesgoEspacial).length;

    return {
      ...sec,
      totalProyectos: projs.length,
      criticos,
      riesgos,
      plataformas
    };
  }).sort((a, b) => b.totalProyectos - a.totalProyectos);

  const totalPlataformas = secretarias.reduce((acc, s) => acc + s.plataformas.length, 0);
  const totalCriticos = listaFiltrada.filter(esProyectoCriticoEspacial).length;
  const totalRiesgos = listaFiltrada.filter(esProyectoRiesgoEspacial).length;

  return {
    totalProyectos: listaFiltrada.length,
    totalSecretarias: secretarias.length,
    totalPlataformas,
    totalCriticos,
    totalRiesgos,
    secretarias
  };
}

function escapeEspacial(val) {
  return String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function espacialIrNivel1() {
  spatialState.selectedSecId = null;
  spatialState.selectedPlatId = null;
  spatialState.selectedProjKey = null;
  spatialState.zoom = 1;
  renderEspacial();
}

function espacialSeleccionarSecretaria(secId) {
  if (!secId) {
    espacialIrNivel1();
    return;
  }
  spatialState.selectedSecId = secId;
  spatialState.selectedPlatId = null;
  spatialState.selectedProjKey = null;
  renderEspacial();
}

function espacialSeleccionarPlataforma(platId) {
  spatialState.selectedPlatId = spatialState.selectedPlatId === platId ? null : platId;
  spatialState.selectedProjKey = null;
  renderEspacial();
}

function espacialSeleccionarProyecto(idKey) {
  spatialState.selectedProjKey = spatialState.selectedProjKey === idKey ? null : idKey;
  renderEspacial();
}

function espacialCambiarFiltro(mode) {
  spatialState.filterMode = mode;
  spatialState.selectedProjKey = null;
  renderEspacial();
}

function espacialBuscarTexto(val) {
  spatialState.searchQuery = val || "";
  renderEspacial();
  const inp = document.getElementById("spatialSearchInput");
  if (inp) {
    inp.focus();
    const len = inp.value.length;
    inp.setSelectionRange(len, len);
  }
}

function espacialAjustarZoom(delta) {
  spatialState.zoom = Math.min(1.45, Math.max(0.65, Number((spatialState.zoom + delta).toFixed(2))));
  const stage = document.getElementById("spatialCanvasStage");
  const label = document.getElementById("spatialZoomReadout");
  if (stage) stage.style.transform = `scale(${spatialState.zoom})`;
  if (label) label.textContent = `${Math.round(spatialState.zoom * 100)}%`;
}

function espacialResetZoom() {
  spatialState.zoom = 1;
  espacialAjustarZoom(0);
}

function renderEspacial() {
  const contenedor = document.getElementById("espacial");
  if (!contenedor) return;

  const arbol = construirArbolEspacial();

  // Validar que las selecciones sigan existiendo tras filtrar
  let activeSec = arbol.secretarias.find(s => s.id === spatialState.selectedSecId) || null;
  if (!activeSec) {
    spatialState.selectedSecId = null;
    spatialState.selectedPlatId = null;
  }
  let activePlat = activeSec ? (activeSec.plataformas.find(pl => pl.id === spatialState.selectedPlatId) || null) : null;
  if (!activePlat) {
    spatialState.selectedPlatId = null;
  }

  let nivelLabel = "NIVEL 1 · MINISTERIO Y SECRETARÍAS";
  let stageTitle = "Constelación de Cartera Ministerial";
  let stageSubtitle = "Haz clic en una esfera de Secretaría para desplegar sus plataformas y proyectos.";
  if (activeSec && !activePlat) {
    nivelLabel = `NIVEL 2 · ${activeSec.nombre.toUpperCase()} — PLATAFORMAS`;
    stageTitle = `${activeSec.nombre} (${activeSec.totalProyectos} iniciativas)`;
    stageSubtitle = "Haz clic en una Plataforma para orbitar sus proyectos o explora el panel lateral.";
  } else if (activeSec && activePlat) {
    nivelLabel = `NIVEL 2 · ${activeSec.sigla} › ${activePlat.nombre.toUpperCase()}`;
    stageTitle = `Plataforma ${activePlat.nombre} (${activePlat.proyectos.length} proyectos)`;
    stageSubtitle = "Haz clic en un proyecto para ver sus acciones (Vista / Edición / Kanban / Eliminar) o doble clic para abrir la ficha.";
  }

  const secOptionsHtml = [
    `<option value="">Todas las Secretarías (Nivel 1)</option>`,
    ...arbol.secretarias.map(s => `<option value="${escapeEspacial(s.id)}" ${s.id === spatialState.selectedSecId ? "selected" : ""}>${escapeEspacial(s.nombre)} (${s.totalProyectos})</option>`)
  ].join("");

  contenedor.innerHTML = `
    <div class="pmo-wrapper spatial-wrapper">
      <!-- Toolbar Superior de Filtros y Zoom -->
      <div class="spatial-toolbar">
        <div class="spatial-filter-pills">
          <button type="button" class="spatial-pill ${spatialState.filterMode === 'todas' ? 'active' : ''}" onclick="espacialCambiarFiltro('todas')">
            <span class="material-symbols-outlined">account_tree</span>
            <span>Todas (${arbol.totalProyectos})</span>
          </button>
          <button type="button" class="spatial-pill is-crit ${spatialState.filterMode === 'criticas' ? 'active' : ''}" onclick="espacialCambiarFiltro('criticas')">
            <span class="material-symbols-outlined">priority_high</span>
            <span>Críticas / Alta (${arbol.totalCriticos})</span>
          </button>
          <button type="button" class="spatial-pill is-risk ${spatialState.filterMode === 'riesgo' ? 'active' : ''}" onclick="espacialCambiarFiltro('riesgo')">
            <span class="material-symbols-outlined">warning</span>
            <span>En Riesgo (${arbol.totalRiesgos})</span>
          </button>
          <button type="button" class="spatial-pill is-dep ${spatialState.filterMode === 'dependencias' ? 'active' : ''}" onclick="espacialCambiarFiltro('dependencias')">
            <span class="material-symbols-outlined">share</span>
            <span>Multi-plataforma</span>
          </button>
        </div>

        <div class="spatial-controls-right">
          <input type="text" id="spatialSearchInput" class="spatial-search-input" placeholder="Buscar código, proyecto, plataforma..." value="${escapeEspacial(spatialState.searchQuery)}" oninput="espacialBuscarTexto(this.value)">
          <select class="spatial-sec-select" onchange="espacialSeleccionarSecretaria(this.value)" aria-label="Seleccionar Secretaría">
            ${secOptionsHtml}
          </select>
          <div class="spatial-zoom-box">
            <button type="button" onclick="espacialAjustarZoom(-0.15)" title="Alejar"><span class="material-symbols-outlined">zoom_out</span></button>
            <span id="spatialZoomReadout">${Math.round(spatialState.zoom * 100)}%</span>
            <button type="button" onclick="espacialAjustarZoom(0.15)" title="Acercar"><span class="material-symbols-outlined">zoom_in</span></button>
            <button type="button" class="spatial-zoom-reset" onclick="espacialResetZoom()">1:1</button>
          </div>
          <button type="button" class="btn btn-outline" style="padding:5px 10px; font-size:12px; display:inline-flex; align-items:center; gap:4px;" onclick="espacialIrNivel1()">
            <span class="material-symbols-outlined" style="font-size:16px;">unfold_less</span>
            <span>Nivel 1</span>
          </button>
        </div>
      </div>

      <!-- Breadcrumb de Navegación -->
      <div class="spatial-breadcrumb-bar">
        <div class="spatial-breadcrumbs">
          <button type="button" class="spatial-crumb ${!activeSec ? 'is-current' : ''}" onclick="espacialIrNivel1()">
            <span class="material-symbols-outlined">account_balance</span>
            <span>Nivel 1: Ministerio (${arbol.totalSecretarias} Secretarías)</span>
          </button>
          ${activeSec ? `
            <span class="material-symbols-outlined spatial-crumb-sep">chevron_right</span>
            <button type="button" class="spatial-crumb ${activeSec && !activePlat ? 'is-current' : ''}" onclick="espacialSeleccionarPlataforma(null)">
              <span class="material-symbols-outlined">hub</span>
              <span>Nivel 2: ${escapeEspacial(activeSec.nombre)}</span>
            </button>
          ` : ''}
          ${activePlat ? `
            <span class="material-symbols-outlined spatial-crumb-sep">chevron_right</span>
            <span class="spatial-crumb is-current">
              <span class="material-symbols-outlined">dns</span>
              <span>${escapeEspacial(activePlat.nombre)} (${activePlat.proyectos.length})</span>
            </span>
          ` : ''}
        </div>

        <div class="spatial-legend">
          <span class="spatial-legend-item"><span class="spatial-dot is-high"></span>Alta / Crítica</span>
          <span class="spatial-legend-item"><span class="spatial-dot is-med"></span>Media</span>
          <span class="spatial-legend-item"><span class="spatial-dot is-low"></span>Baja</span>
          <span class="spatial-legend-item"><span class="spatial-line-dashed"></span>Cruce plataformas</span>
        </div>
      </div>

      <!-- Cuerpo Principal: Lienzo Planetario + Inspector Lateral -->
      <div class="spatial-main-grid">
        <section class="spatial-canvas-panel">
          <div class="spatial-stage-header">
            <div>
              <span class="spatial-level-badge">${nivelLabel}</span>
              <h2 class="spatial-stage-title">${escapeEspacial(stageTitle)}</h2>
              <p class="spatial-stage-subtitle">${escapeEspacial(stageSubtitle)}</p>
            </div>
          </div>

          <div class="spatial-stage-viewport">
            <div id="spatialCanvasStage" class="spatial-canvas-stage" style="transform: scale(${spatialState.zoom});">
              <svg id="spatialSvgLayer" class="spatial-svg-layer" viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid meet"></svg>
              <div id="spatialNodesLayer" class="spatial-nodes-layer"></div>
            </div>
          </div>
        </section>

        <aside class="spatial-inspector-panel" id="spatialInspectorPanel"></aside>
      </div>
    </div>
  `;

  dibujarGrafoEspacial(arbol, activeSec, activePlat);
  renderInspectorEspacial(arbol, activeSec, activePlat);
}

function svgElEspacial(tag, attrs = {}) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  return el;
}

function dibujarCurvaEspacial(svg, x1, y1, x2, y2, color, isDashed = false, opacity = 0.5) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2 - (isDashed ? 28 : 0);
  const path = svgElEspacial("path", {
    d: `M ${x1} ${y1} Q ${mx} ${my}, ${x2} ${y2}`,
    fill: "none",
    stroke: color,
    "stroke-width": isDashed ? "2" : "1.8",
    "stroke-opacity": String(opacity),
    ...(isDashed ? { "stroke-dasharray": "5 4" } : {})
  });
  svg.appendChild(path);
}

function crearEsferaHtml({ x, y, sizePx, colorHex, badgeTop, title, subtitle, onclickAttr, ondblclickAttr = "", borderHex = "", active = false, dimmed = false, isSatellite = false }) {
  const leftPct = (x / 1000) * 100;
  const topPct = (y / 560) * 100;
  const ringStyle = borderHex
    ? `border: 2.5px solid ${borderHex};`
    : `border: 2px solid rgba(255,255,255,0.45);`;
  const activeRing = active ? `box-shadow: 0 0 0 4px rgba(59,130,246,0.35), 0 0 26px ${colorHex}99;` : `box-shadow: 0 0 20px ${colorHex}66, inset 0 0 10px rgba(255,255,255,0.35);`;

  return `
    <button type="button"
      onclick="${onclickAttr}"
      ${ondblclickAttr ? `ondblclick="${ondblclickAttr}"` : ""}
      style="left: ${leftPct}%; top: ${topPct}%; opacity: ${dimmed ? "0.42" : "1"};"
      class="spatial-orb-btn ${active ? "is-selected" : ""} ${isSatellite ? "is-satellite" : ""}">
      <span class="spatial-orb-sphere" style="width:${sizePx}px; height:${sizePx}px; background: radial-gradient(circle at 32% 30%, #ffffffb0, ${colorHex} 58%, ${colorHex}99); ${ringStyle} ${activeRing}">
        ${badgeTop ? `<span class="spatial-orb-inner-code">${escapeEspacial(badgeTop)}</span>` : ""}
      </span>
      <span class="spatial-orb-label">
        <span class="spatial-orb-title">${escapeEspacial(title)}</span>
        ${subtitle ? `<span class="spatial-orb-sub">${escapeEspacial(subtitle)}</span>` : ""}
      </span>
    </button>
  `;
}

function dibujarGrafoEspacial(arbol, activeSec, activePlat) {
  const svg = document.getElementById("spatialSvgLayer");
  const nodes = document.getElementById("spatialNodesLayer");
  if (!svg || !nodes) return;

  svg.innerHTML = "";
  let nodesHtml = "";

  if (arbol.totalProyectos === 0) {
    nodes.innerHTML = `
      <div class="spatial-empty-msg">
        <span class="material-symbols-outlined" style="font-size:36px; opacity:0.5;">search_off</span>
        <p>No hay proyectos que coincidan con el filtro seleccionado.</p>
      </div>
    `;
    return;
  }

  // NIVEL 1: Ministerio (Centro) -> Secretarías (Órbita planetaria conectada)
  if (!activeSec) {
    const cx = 500;
    const cy = 280;
    nodesHtml += crearEsferaHtml({
      x: cx,
      y: cy,
      sizePx: 74,
      colorHex: "#2563eb",
      badgeTop: "MCH",
      title: "Ministerio",
      subtitle: `${arbol.totalProyectos} proyectos · ${arbol.totalSecretarias} sec.`,
      onclickAttr: "espacialIrNivel1()",
      active: true
    });

    const secs = arbol.secretarias;
    const count = secs.length;
    const rx = count <= 4 ? 275 : 335;
    const ry = count <= 4 ? 155 : 185;

    secs.forEach((sec, idx) => {
      const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / Math.max(1, count);
      const sx = cx + rx * Math.cos(angle);
      const sy = cy + ry * Math.sin(angle);
      const size = Math.min(64, Math.max(40, 34 + Math.round(sec.totalProyectos * 1.4)));

      dibujarCurvaEspacial(svg, cx, cy, sx, sy, sec.colorHex, false, 0.55);
      nodesHtml += crearEsferaHtml({
        x: sx,
        y: sy,
        sizePx: size,
        colorHex: sec.colorHex,
        badgeTop: sec.sigla,
        title: sec.nombre,
        subtitle: `${sec.totalProyectos} proy · ${sec.plataformas.length} plat.${sec.riesgos > 0 ? ` · ${sec.riesgos}⚠` : ""}`,
        borderHex: sec.riesgos > 0 ? "#fca5a5" : "",
        onclickAttr: `espacialSeleccionarSecretaria('${escapeEspacial(sec.id)}')`
      });
    });

    nodes.innerHTML = nodesHtml;
    return;
  }

  // NIVEL 2: Secretaría seleccionada -> Plataformas (y si hay Plataforma enfocada, Satélites de Proyectos)
  const coreX = 95;
  const coreY = 82;
  nodesHtml += crearEsferaHtml({
    x: coreX,
    y: coreY,
    sizePx: 34,
    colorHex: "#2563eb",
    badgeTop: "MCH",
    title: "Ministerio",
    subtitle: "Volver Nivel 1",
    onclickAttr: "espacialIrNivel1()"
  });

  // Otras Secretarías minimizadas en el borde izquierdo para cambio rápido
  const otrasSecs = arbol.secretarias.filter(s => s.id !== activeSec.id).slice(0, 6);
  otrasSecs.forEach((o, i) => {
    const oy = 175 + i * 64;
    dibujarCurvaEspacial(svg, coreX, coreY, 95, oy, o.colorHex, false, 0.25);
    nodesHtml += crearEsferaHtml({
      x: 95,
      y: oy,
      sizePx: 26,
      colorHex: o.colorHex,
      badgeTop: o.sigla,
      title: o.nombre,
      onclickAttr: `espacialSeleccionarSecretaria('${escapeEspacial(o.id)}')`,
      dimmed: true
    });
  });

  // Esfera de Secretaría en Foco
  const secX = activePlat ? 260 : 335;
  const secY = 280;
  dibujarCurvaEspacial(svg, coreX, coreY, secX, secY, activeSec.colorHex, false, 0.55);
  nodesHtml += crearEsferaHtml({
    x: secX,
    y: secY,
    sizePx: 66,
    colorHex: activeSec.colorHex,
    badgeTop: activeSec.sigla,
    title: activeSec.nombre,
    subtitle: `${activeSec.totalProyectos} proy · ${activeSec.plataformas.length} plat.`,
    onclickAttr: "espacialSeleccionarPlataforma(null)",
    active: !activePlat
  });

  // Distribución espacial de Plataformas de esa Secretaría
  const plats = activeSec.plataformas;
  const platCoords = new Map();

  if (!activePlat) {
    const pCount = plats.length;
    plats.forEach((plat, idx) => {
      let px = 690;
      let py = 280;

      if (pCount === 1) {
        px = 680;
        py = 280;
      } else if (pCount <= 6) {
        const arcSpan = Math.min(390, (pCount - 1) * 84);
        py = 280 - arcSpan / 2 + idx * (arcSpan / (pCount - 1));
        const norm = (idx / (pCount - 1)) - 0.5;
        px = 735 - Math.abs(norm) * 145;
      } else {
        // Dos arcos escalonados para cuando una Secretaría tiene 7-14+ plataformas
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const rowsInCol = Math.ceil(pCount / 2);
        py = 110 + row * (350 / Math.max(1, rowsInCol - 1));
        px = col === 0 ? 595 : 825;
      }

      platCoords.set(plat.id, { x: px, y: py });
      dibujarCurvaEspacial(svg, secX, secY, px, py, plat.colorHex, false, 0.5);

      const size = Math.min(54, Math.max(36, 32 + plat.proyectos.length * 2));
      const critPlat = plat.proyectos.filter(item => esProyectoCriticoEspacial(item.p)).length;
      nodesHtml += crearEsferaHtml({
        x: px,
        y: py,
        sizePx: size,
        colorHex: plat.colorHex,
        badgeTop: plat.nombre.slice(0, 3).toUpperCase(),
        title: plat.nombre,
        subtitle: `${plat.proyectos.length} proy.${critPlat > 0 ? ` · ${critPlat} crít.` : ""}`,
        borderHex: critPlat > 0 ? "#fca5a5" : "",
        onclickAttr: `espacialSeleccionarPlataforma('${escapeEspacial(plat.id)}')`
      });
    });

    // Conexiones reales entre plataformas compartidas por el mismo proyecto
    const drawnPairs = new Set();
    activeSec.linksPlataformas.forEach(([idA, idB]) => {
      const pairKey = [idA, idB].sort().join("|");
      if (drawnPairs.has(pairKey)) return;
      drawnPairs.add(pairKey);
      const cA = platCoords.get(idA);
      const cB = platCoords.get(idB);
      if (cA && cB) {
        dibujarCurvaEspacial(svg, cA.x, cA.y, cB.x, cB.y, "#fca5a5", true, 0.85);
      }
    });
  } else {
    // Plataforma en Foco + Satélites de Proyectos alrededor (top 10 en órbita para evitar colisiones)
    const platX = 510;
    const platY = 280;
    dibujarCurvaEspacial(svg, secX, secY, platX, platY, activePlat.colorHex, false, 0.65);

    nodesHtml += crearEsferaHtml({
      x: platX,
      y: platY,
      sizePx: 58,
      colorHex: activePlat.colorHex,
      badgeTop: activePlat.nombre.slice(0, 4).toUpperCase(),
      title: activePlat.nombre,
      subtitle: `${activePlat.proyectos.length} proyectos`,
      onclickAttr: "espacialSeleccionarPlataforma(null)",
      active: !spatialState.selectedProjKey
    });

    // Otras plataformas de la misma Secretaría en pequeño arriba/abajo para cambio ágil
    const otrasPlats = plats.filter(pl => pl.id !== activePlat.id).slice(0, 4);
    otrasPlats.forEach((op, idx) => {
      const oy = idx < 2 ? (90 + idx * 65) : (415 + (idx - 2) * 65);
      dibujarCurvaEspacial(svg, secX, secY, 315, oy, op.colorHex, false, 0.28);
      nodesHtml += crearEsferaHtml({
        x: 315,
        y: oy,
        sizePx: 24,
        colorHex: op.colorHex,
        badgeTop: op.nombre.slice(0, 2).toUpperCase(),
        title: op.nombre,
        onclickAttr: `espacialSeleccionarPlataforma('${escapeEspacial(op.id)}')`,
        dimmed: true
      });
    });

    // Ordenar proyectos priorizando críticos/riesgo en órbita (hasta 10 satélites limpios)
    const ordenados = [...activePlat.proyectos].sort((a, b) => {
      const score = x => (esProyectoRiesgoEspacial(x.p) ? 4 : 0) + (esProyectoCriticoEspacial(x.p) ? 2 : 0);
      return score(b) - score(a);
    });
    const maxSatelites = 10;
    const visibles = ordenados.slice(0, maxSatelites);
    const extraCount = ordenados.length - visibles.length;

    visibles.forEach(({ p, idKey }, idx) => {
      const n = visibles.length + (extraCount > 0 ? 1 : 0);
      const angle = n === 1 ? 0 : (-Math.PI * 0.44) + (idx * (Math.PI * 0.88)) / Math.max(1, n - 1);
      const radiusX = n <= 5 ? 250 : 285;
      const radiusY = n <= 5 ? 195 : 225;
      const jx = platX + radiusX * Math.cos(angle);
      const jy = platY + radiusY * Math.sin(angle);

      const prioHex = colorPrioridadEspacial(p.prioridad);
      const isSelected = spatialState.selectedProjKey === idKey;
      dibujarCurvaEspacial(svg, platX, platY, jx, jy, prioHex, esProyectoRiesgoEspacial(p), isSelected ? 0.95 : 0.55);

      const tituloCorto = (p.proyecto || "Sin nombre").length > 26
        ? `${(p.proyecto || "").slice(0, 24)}…`
        : (p.proyecto || "Sin nombre");

      nodesHtml += crearEsferaHtml({
        x: jx,
        y: jy,
        sizePx: 28,
        colorHex: activePlat.colorHex,
        badgeTop: (p.codigo || "REQ").replace("REQ-", ""),
        title: `${p.codigo || "REQ"} · ${tituloCorto}`,
        subtitle: p.estado || "",
        borderHex: prioHex,
        onclickAttr: `espacialSeleccionarProyecto('${escapeEspacial(idKey)}')`,
        ondblclickAttr: `verProyecto('${escapeEspacial(idKey)}')`,
        active: isSelected,
        isSatellite: true
      });
    });

    if (extraCount > 0) {
      const angle = Math.PI * 0.44;
      const jx = platX + 285 * Math.cos(angle);
      const jy = platY + 225 * Math.sin(angle);
      dibujarCurvaEspacial(svg, platX, platY, jx, jy, "#94a3b8", true, 0.45);
      nodesHtml += crearEsferaHtml({
        x: jx,
        y: jy,
        sizePx: 28,
        colorHex: "#64748b",
        badgeTop: `+${extraCount}`,
        title: `${extraCount} más en panel`,
        subtitle: "Ver lista derecha ›",
        onclickAttr: `document.getElementById('spatialInspectorList')?.focus()`,
        isSatellite: true
      });
    }
  }

  nodes.innerHTML = nodesHtml;
}

function renderInspectorEspacial(arbol, activeSec, activePlat) {
  const panel = document.getElementById("spatialInspectorPanel");
  if (!panel) return;

  const puedeEditar = typeof window.API === "undefined" || !window.API.isAuthenticated() || window.API.hasRole(["admin", "pmo"]);

  // NIVEL 3: Proyecto Seleccionado -> Tarjeta Contextual + Acciones Directas (Vista / Edición / Kanban / Eliminar / Gantt)
  if (spatialState.selectedProjKey) {
    const p = proyectos.find(item => String(item.id || item.codigo || item.proyecto) === spatialState.selectedProjKey);
    if (p) {
      const idKey = escapeEspacial(String(p.id || p.codigo || p.proyecto));
      const tieneGantt = p.gantt && Array.isArray(p.gantt.items) && p.gantt.items.length > 0;
      const cantTickets = Array.isArray(p.tickets) ? p.tickets.length : 0;

      panel.innerHTML = `
        <div class="spatial-inspector-head">
          <div>
            <span class="spatial-inspector-eyebrow">NIVEL 3 · ACCIONES DE PROYECTO</span>
            <h3>${escapeEspacial(p.codigo || "REQ")} — ${escapeEspacial(p.proyecto)}</h3>
          </div>
          <button type="button" class="btn-icon" onclick="espacialSeleccionarProyecto(null)" title="Volver al listado">
            <span class="material-symbols-outlined">arrow_back</span>
          </button>
        </div>

        <div class="spatial-proj-card">
          <div class="spatial-proj-badges">
            <span class="badge-area-pill ${typeof obtenerClaseArea === "function" ? obtenerClaseArea(p.area) : ""}">${escapeEspacial(p.area || "General")}</span>
            <span class="badge-mono-code">${escapeEspacial(p.prioridad || "Media")}</span>
          </div>

          <div class="spatial-proj-meta-grid">
            <div><span>Estado</span><strong>${escapeEspacial(p.estado || "-")}</strong></div>
            <div><span>Responsable</span><strong>${escapeEspacial(p.responsable || "-")}</strong></div>
            <div><span>Fecha Límite</span><strong>${escapeEspacial(p.fechaLimite || "Sin plazo")}</strong></div>
            <div><span>Plataformas</span><strong>${escapeEspacial(p.dependencias || "Sin definir")}</strong></div>
          </div>

          ${p.proximoPaso ? `<div class="spatial-proj-note"><strong>Próximo paso:</strong> ${escapeEspacial(p.proximoPaso)}</div>` : ""}
          ${p.riesgos ? `<div class="spatial-proj-note is-risk"><strong>Riesgos:</strong> ${escapeEspacial(p.riesgos)}</div>` : ""}
          <div class="text-muted" style="font-size:11.5px;">Tickets: ${cantTickets} • Gantt: ${tieneGantt ? `${p.gantt.items.length} ítems` : "No cargado"}</div>
        </div>

        <div class="spatial-action-grid">
          <button type="button" class="btn btn-primary spatial-action-btn" onclick="verProyecto('${idKey}')">
            <span class="material-symbols-outlined">visibility</span>
            <span>Vista (Ficha)</span>
          </button>
          <button type="button" class="btn btn-outline spatial-action-btn" onclick="abrirModalTarjetaKanban('${idKey}')">
            <span class="material-symbols-outlined">view_kanban</span>
            <span>Kanban / Hitos</span>
          </button>
          ${puedeEditar ? `
            <button type="button" class="btn btn-outline spatial-action-btn" onclick="editarProyecto('${idKey}')">
              <span class="material-symbols-outlined">edit</span>
              <span>Edición</span>
            </button>
            <button type="button" class="btn btn-outline spatial-action-btn is-danger" onclick="eliminarProyecto('${idKey}')">
              <span class="material-symbols-outlined">delete</span>
              <span>Eliminar</span>
            </button>
          ` : ""}
          ${tieneGantt ? `
            <button type="button" class="btn btn-outline spatial-action-btn" style="grid-column: 1 / -1;" onclick="abrirGanttProyecto('${idKey}')">
              <span class="material-symbols-outlined">view_timeline</span>
              <span>Abrir Cronograma Gantt (${p.gantt.items.length} ítems)</span>
            </button>
          ` : ""}
        </div>

        <div class="spatial-inspector-footer">
          <button type="button" class="btn btn-outline" style="width:100%;" onclick="espacialSeleccionarProyecto(null)">
            ← Volver a la lista de ${activePlat ? escapeEspacial(activePlat.nombre) : "proyectos"}
          </button>
        </div>
      `;
      return;
    }
  }

  // NIVEL 2b: Lista completa de proyectos de la Plataforma seleccionada
  if (activeSec && activePlat) {
    panel.innerHTML = `
      <div class="spatial-inspector-head">
        <div>
          <span class="spatial-inspector-eyebrow">PROYECTOS DE LA PLATAFORMA</span>
          <h3>${escapeEspacial(activePlat.nombre)} (${activePlat.proyectos.length})</h3>
          <small class="text-muted">${escapeEspacial(activeSec.nombre)}</small>
        </div>
        <button type="button" class="btn-icon" onclick="espacialSeleccionarPlataforma(null)" title="Volver a plataformas">
          <span class="material-symbols-outlined">arrow_back</span>
        </button>
      </div>

      <div id="spatialInspectorList" tabindex="-1" class="spatial-inspector-list">
        ${activePlat.proyectos.map(({ p, idKey }) => {
          const prioHex = colorPrioridadEspacial(p.prioridad);
          return `
            <div class="spatial-list-card" style="border-left: 3px solid ${prioHex};">
              <div class="spatial-list-card-top" onclick="espacialSeleccionarProyecto('${escapeEspacial(idKey)}')">
                <span class="badge-mono-code" style="font-size:10px;">${escapeEspacial(p.codigo || "REQ")}</span>
                <span class="text-muted" style="font-size:11px;">${escapeEspacial(p.estado || "")}</span>
              </div>
              <div class="spatial-list-card-title" onclick="espacialSeleccionarProyecto('${escapeEspacial(idKey)}')">${escapeEspacial(p.proyecto)}</div>
              <div class="spatial-list-card-actions">
                <button type="button" title="Vista completa" onclick="verProyecto('${escapeEspacial(idKey)}')"><span class="material-symbols-outlined">visibility</span></button>
                <button type="button" title="Kanban / Hitos" onclick="abrirModalTarjetaKanban('${escapeEspacial(idKey)}')"><span class="material-symbols-outlined">view_kanban</span></button>
                ${puedeEditar ? `
                  <button type="button" title="Editar" onclick="editarProyecto('${escapeEspacial(idKey)}')"><span class="material-symbols-outlined">edit</span></button>
                  <button type="button" class="is-danger" title="Eliminar" onclick="eliminarProyecto('${escapeEspacial(idKey)}')"><span class="material-symbols-outlined">delete</span></button>
                ` : ""}
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
    return;
  }

  // NIVEL 2: Foco por Plataformas de la Secretaría seleccionada
  if (activeSec) {
    panel.innerHTML = `
      <div class="spatial-inspector-head">
        <div>
          <span class="spatial-inspector-eyebrow">FOCO POR PLATAFORMAS</span>
          <h3>${escapeEspacial(activeSec.nombre)}</h3>
          <small class="text-muted">${activeSec.plataformas.length} plataformas • ${activeSec.totalProyectos} proyectos</small>
        </div>
        <button type="button" class="btn-icon" onclick="espacialIrNivel1()" title="Volver a Secretarías">
          <span class="material-symbols-outlined">arrow_back</span>
        </button>
      </div>

      <div class="spatial-inspector-list">
        ${activeSec.plataformas.map(plat => {
          const critCount = plat.proyectos.filter(x => esProyectoCriticoEspacial(x.p)).length;
          return `
            <button type="button" class="spatial-sec-list-item" onclick="espacialSeleccionarPlataforma('${escapeEspacial(plat.id)}')">
              <div>
                <div class="spatial-sec-list-name">${escapeEspacial(plat.nombre)}</div>
                <div class="text-muted" style="font-size:11.5px;">${plat.proyectos.length} proyectos${critCount > 0 ? ` • ${critCount} críticos` : ""}</div>
              </div>
              <span class="material-symbols-outlined">chevron_right</span>
            </button>
          `;
        }).join("")}
      </div>

      <div class="spatial-summary-kpis">
        <div><span>Plataformas</span><strong>${activeSec.plataformas.length}</strong></div>
        <div><span>Críticos / Riesgo</span><strong>${activeSec.criticos} / ${activeSec.riesgos}</strong></div>
      </div>
    `;
    return;
  }

  // NIVEL 1: Resumen Ejecutivo de Secretarías
  panel.innerHTML = `
    <div class="spatial-inspector-head">
      <div>
        <span class="spatial-inspector-eyebrow">INSPECTOR ESPACIAL</span>
        <h3>Secretarías Activas (${arbol.totalSecretarias})</h3>
        <small class="text-muted">Haz clic para explorar sus plataformas</small>
      </div>
    </div>

    <div class="spatial-inspector-list">
      ${arbol.secretarias.map(sec => `
        <button type="button" class="spatial-sec-list-item" onclick="espacialSeleccionarSecretaria('${escapeEspacial(sec.id)}')">
          <div style="display:flex; align-items:center; gap:8px; min-width:0;">
            <span class="spatial-color-dot" style="background:${sec.colorHex};"></span>
            <div style="min-width:0;">
              <div class="spatial-sec-list-name">${escapeEspacial(sec.nombre)}</div>
              <div class="text-muted" style="font-size:11.5px;">${sec.plataformas.length} plataformas • ${sec.totalProyectos} proy.</div>
            </div>
          </div>
          <span class="material-symbols-outlined">arrow_forward</span>
        </button>
      `).join("")}
    </div>

    <div class="spatial-summary-kpis">
      <div><span>Plataformas</span><strong>${arbol.totalPlataformas}</strong></div>
      <div><span>Proyectos (Crít.)</span><strong>${arbol.totalProyectos} (${arbol.totalCriticos})</strong></div>
    </div>
  `;
}
