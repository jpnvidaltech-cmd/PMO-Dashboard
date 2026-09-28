// js/app.js - Orquestador Principal, Navegación y Eventos Globales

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
  } else if (id === "planner") {
    renderPlanner();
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
      cerrarModalProyecto();
      if (typeof cerrarModalTarjetaKanban === "function") cerrarModalTarjetaKanban();
      if (typeof cerrarModalImportar === "function") cerrarModalImportar();
    }
  });

  // Cerrar modales al hacer clic fuera del contenido
  window.addEventListener("click", (e) => {
    const modalP = document.getElementById("modalProyecto");
    const modalI = document.getElementById("modalImportar");
    const modalT = document.getElementById("modalTarjetaKanban");
    if (modalP && e.target === modalP) cerrarModalProyecto();
    if (modalI && e.target === modalI && typeof cerrarModalImportar === "function") cerrarModalImportar();
    if (modalT && e.target === modalT && typeof cerrarModalTarjetaKanban === "function") cerrarModalTarjetaKanban();
  });
});
