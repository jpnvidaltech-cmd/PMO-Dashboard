// js/app.js - Orquestador Principal, Navegación, Tema Claro/Oscuro y Eventos Globales

const THEME_STORAGE_KEY = "DASHMCH_THEME";

function aplicarTema(tema) {
  const esOscuro = tema === "dark";
  document.documentElement.setAttribute("data-theme", esOscuro ? "dark" : "light");
  localStorage.setItem(THEME_STORAGE_KEY, esOscuro ? "dark" : "light");

  const iconEl = document.getElementById("themeToggleIcon");
  const labelEl = document.getElementById("themeToggleLabel");
  const btnTheme = document.getElementById("btnThemeToggle");
  if (iconEl) iconEl.textContent = esOscuro ? "light_mode" : "dark_mode";
  if (labelEl) labelEl.textContent = esOscuro ? "Claro" : "Oscuro";
  if (btnTheme) {
    btnTheme.title = esOscuro ? "Cambiar a Modo Claro" : "Cambiar a Modo Oscuro";
  }

  if (typeof Chart !== "undefined" && Chart.defaults) {
    Chart.defaults.color = esOscuro ? "#e2e8f0" : "#475569";
    Chart.defaults.borderColor = esOscuro ? "#27272a" : "#e2e8f0";
    const dashboardEl = document.getElementById("dashboard");
    if (dashboardEl && dashboardEl.style.display !== "none" && typeof renderDashboard === "function") {
      renderDashboard();
    }
  }
}

function toggleTheme() {
  const actual = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  aplicarTema(actual === "dark" ? "light" : "dark");
}

// Aplicar tema guardado inmediatamente si existe
(function inicializarTemaTemprano() {
  const guardado = localStorage.getItem(THEME_STORAGE_KEY);
  if (guardado === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  }
})();

function mostrarVista(id) {
  // Ocultar todas las vistas
  document.querySelectorAll(".view-section").forEach(s => {
    s.style.display = "none";
  });

  // Mostrar la seleccionada
  const seccion = document.getElementById(id);
  if (seccion) {
    seccion.style.display = "block";
  }

  // Actualizar botones de navegación
  document.querySelectorAll(".nav-tab").forEach(btn => {
    btn.classList.remove("active");
  });

  const tabActual = document.getElementById(`tab-${id}`);
  if (tabActual) {
    tabActual.classList.add("active");
  }

  // Renderizar contenido de la vista activa
  if (id === "dashboard") {
    renderDashboard();
  } else if (id === "pmo") {
    renderPMO();
  } else if (id === "espacial") {
    if (typeof renderEspacial === "function") renderEspacial();
  } else if (id === "planner") {
    renderPlanner();
  } else if (id === "gantt") {
    if (typeof renderGantt === "function") renderGantt();
  }
}

// Sistema de Notificaciones Toast
function mostrarToast(mensaje, tipo = "info") {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast toast-${tipo}`;
  toast.innerHTML = `
    <span class="toast-icon">${tipo === 'success' ? '✓' : tipo === 'error' ? '✕' : 'ℹ'}</span>
    <span class="toast-message">${mensaje}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("fade-out");
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// Inicialización de la Aplicación
window.addEventListener("DOMContentLoaded", async () => {
  aplicarTema(localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light");

  try {
    if (typeof cargar === "function") {
      await cargar();
    } else if (typeof cargarProyectos === "function") {
      await cargarProyectos();
    }
  } catch (err) {
    console.error("Error al cargar datos:", err);
  }

  // Vista inicial por defecto: Dashboard
  mostrarVista("dashboard");

  // Escuchar cierre de modales con Escape
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      cerrarMenusTopbar();
      cerrarModalProyecto();
      if (typeof cerrarModalTarjetaKanban === "function") cerrarModalTarjetaKanban();
      if (typeof cerrarModalImportar === "function") cerrarModalImportar();
    }
  });

  // Cerrar únicamente modales de solo lectura/tarjeta al hacer clic fuera.
  // Se evita cerrar #modalProyecto y #modalImportar por clic externo para no perder datos al editar.
  window.addEventListener("click", (e) => {
    if (!e.target.closest(".topbar-dropdown")) {
      cerrarMenusTopbar();
    }
    const modalT = document.getElementById("modalTarjetaKanban");
    if (modalT && e.target === modalT && typeof cerrarModalTarjetaKanban === "function") cerrarModalTarjetaKanban();
  });
});

function toggleTopbarDropdown(id, event) {
  if (event) event.stopPropagation();
  const target = document.getElementById(id);
  if (!target) return;
  const estabaAbierto = target.classList.contains("is-open");
  cerrarMenusTopbar();
  if (!estabaAbierto) {
    target.classList.add("is-open");
    const btn = target.querySelector("button[aria-haspopup]");
    if (btn) btn.setAttribute("aria-expanded", "true");
  }
}

function cerrarMenusTopbar() {
  document.querySelectorAll(".topbar-dropdown.is-open").forEach(el => {
    el.classList.remove("is-open");
    const btn = el.querySelector("button[aria-haspopup]");
    if (btn) btn.setAttribute("aria-expanded", "false");
  });
}
