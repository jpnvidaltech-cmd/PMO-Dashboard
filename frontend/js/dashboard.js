// js/dashboard.js - Renderizado del Dashboard y Gráficos Ejecutivos

let chartArea = null;
let chartEstado = null;

function renderDashboard() {
  const contenedor = document.getElementById("dashboard");
  if (!contenedor) return;

  const total = proyectos.length;
  const desarrollos = proyectos.filter(p => (p.tipo || "").toLowerCase() === "desarrollo").length;
  const contratacionesLicitaciones = proyectos.filter(p => {
    const t = (p.tipo || "").toLowerCase();
    return t === "contratación" || t === "contratacion" || t === "licitación" || t === "licitacion";
  }).length;
  const infraestructura = proyectos.filter(p => (p.tipo || "").toLowerCase() === "infraestructura").length;
  const cumplimientoAuditorias = proyectos.filter(p => {
    const t = (p.tipo || "").toLowerCase();
    return t.includes("cumplimiento") || t.includes("auditor") || t.includes("oficio") || t.includes("legal");
  }).length;
  const prioridadAlta = proyectos.filter(p => (p.prioridad || "").toLowerCase() === "alta").length;

  // Conteo por área
  const conteoArea = {};
  proyectos.forEach(p => {
    const a = p.area || "Sin Área";
    conteoArea[a] = (conteoArea[a] || 0) + 1;
  });

  // Conteo por estado
  const conteoEstado = {};
  proyectos.forEach(p => {
    const e = p.estado || "Sin Estado";
    conteoEstado[e] = (conteoEstado[e] || 0) + 1;
  });

  contenedor.innerHTML = `
    <!-- Fila de Tarjetas KPI (6 Indicadores Balanceados) -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-icon total">📊</div>
        <div class="kpi-info">
          <span class="kpi-title">Total Cartera</span>
          <span class="kpi-value">${total}</span>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon dev">💻</div>
        <div class="kpi-info">
          <span class="kpi-title">Desarrollos Software</span>
          <span class="kpi-value">${desarrollos}</span>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon other">📑</div>
        <div class="kpi-info">
          <span class="kpi-title">Contratac. / Licitac.</span>
          <span class="kpi-value">${contratacionesLicitaciones}</span>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon infra">☁️</div>
        <div class="kpi-info">
          <span class="kpi-title">Infraestructura & Nube</span>
          <span class="kpi-value">${infraestructura}</span>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon legal">⚖️</div>
        <div class="kpi-info">
          <span class="kpi-title">Oficios & Auditorías</span>
          <span class="kpi-value">${cumplimientoAuditorias}</span>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon critical">
          <span class="material-symbols-outlined" style="font-size:24px; font-variation-settings:'FILL' 1, 'wght' 500;">flag_2</span>
        </div>
        <div class="kpi-info">
          <span class="kpi-title">Prioridad Alta (Críticos)</span>
          <span class="kpi-value" style="color:#dc2626;">${prioridadAlta}</span>
        </div>
      </div>
    </div>

    <!-- Fila de Gráficos -->
    <div class="charts-grid">
      <div class="card chart-card">
        <div class="card-header">
          <h3>Distribución por Área Solicitante</h3>
        </div>
        <div class="chart-wrapper">
          <canvas id="chartAreaCanvas"></canvas>
        </div>
      </div>

      <div class="card chart-card">
        <div class="card-header">
          <h3>Iniciativas por Estado de Flujo</h3>
        </div>
        <div class="chart-wrapper">
          <canvas id="chartEstadoCanvas"></canvas>
        </div>
      </div>
    </div>

    <!-- Resumen Rápido de Procesos no-desarrollo (Auditorías, Contrataciones e Infraestructura) -->
    <div class="card" style="margin-top: 20px;">
      <div class="card-header" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
        <div>
          <h3>Seguimiento de Oficios, Auditorías y Procesos Contractuales</h3>
          <p class="text-muted">Iniciativas con plazos perentorios o gestión con organismos de control y proveedores.</p>
        </div>
        <button class="btn btn-outline" onclick="mostrarVista('pmo')">Ver Matriz PMO →</button>
      </div>
      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th>Iniciativa / Requerimiento</th>
              <th>Tipo</th>
              <th>Área</th>
              <th>Plazo / Fecha</th>
              <th>Estado</th>
              <th>Complejidad</th>
              <th>Responsable</th>
              <th>Próximo Hito</th>
            </tr>
          </thead>
          <tbody>
            ${proyectos.filter(p => {
              const t = (p.tipo || '').toLowerCase();
              return t !== 'desarrollo' && t !== 'infraestructura';
            }).map(p => {
              const compClass = (p.complejidad || '').toLowerCase().replace(/\s+/g, '-');
              return `
              <tr>
                <td>
                  <strong>${escapeHtml(p.proyecto || '')}</strong>
                  ${p.expediente ? `<div style="font-size:11px; color:#1d4ed8; font-weight:600;">📁 ${escapeHtml(p.expediente)}</div>` : ''}
                </td>
                <td><span class="badge badge-tipo">${escapeHtml(p.tipo || '')}</span></td>
                <td><span class="badge badge-area ${typeof obtenerClaseArea === 'function' ? obtenerClaseArea(p.area) : ''}">${escapeHtml(p.area || '-')}</span></td>
                <td>
                  ${p.fechaLimite ? `<span class="badge" style="background:#fee2e2; color:#b91c1c; font-weight:bold;">⏰ ${escapeHtml(p.fechaLimite)}</span>` : escapeHtml(p.fecha || '-')}
                </td>
                <td>${typeof renderBadgeEstado === 'function' ? renderBadgeEstado(p.estado) : `<span class="badge badge-estado">${escapeHtml(p.estado || '-')}</span>`}</td>
                <td><span class="badge badge-comp-${compClass}">${escapeHtml(p.complejidad || '-')}</span></td>
                <td><small>${escapeHtml(p.responsable || '-')}</small></td>
                <td><small style="color:#2563eb; font-weight:600;">🎯 ${escapeHtml(p.proximoHito || '-')}</small></td>
              </tr>
            `}).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  renderGraficos(conteoArea, conteoEstado);
}

function renderGraficos(conteoArea, conteoEstado) {
  if (typeof Chart === "undefined") {
    console.warn("Chart.js no está cargado");
    return;
  }

  if (chartArea) chartArea.destroy();
  if (chartEstado) chartEstado.destroy();

  const ctxArea = document.getElementById("chartAreaCanvas");
  if (ctxArea) {
    chartArea = new Chart(ctxArea, {
      type: "doughnut",
      data: {
        labels: Object.keys(conteoArea),
        datasets: [{
          data: Object.values(conteoArea),
          backgroundColor: ["#1e3a8a", "#2563eb", "#3b82f6", "#60a5fa", "#93c5fd", "#a855f7", "#ec4899", "#f59e0b"],
          borderWidth: 2,
          borderColor: "#ffffff"
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "bottom" }
        }
      }
    });
  }

  const ctxEstado = document.getElementById("chartEstadoCanvas");
  if (ctxEstado) {
    chartEstado = new Chart(ctxEstado, {
      type: "bar",
      data: {
        labels: Object.keys(conteoEstado),
        datasets: [{
          label: "Iniciativas",
          data: Object.values(conteoEstado),
          backgroundColor: "#2563eb",
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { precision: 0 }
          }
        }
      }
    });
  }
}
