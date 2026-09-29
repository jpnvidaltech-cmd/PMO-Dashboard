// frontend/js/auth-ui.js - Interfaz de Usuario para Autenticación, Sesión y Control de Roles (RBAC)

(function(window) {
  // Manejo de expiración de sesión
  window.onSesionExpirada = function() {
    mostrarModalLogin("Su sesión ha expirado. Ingrese nuevamente.");
    actualizarBarraUsuarioUI();
  };

  /**
   * Abre el modal de Login Corporativo
   */
  function mostrarModalLogin(mensajeError = "") {
    const modal = document.getElementById("modalLogin");
    if (!modal) return;
    modal.classList.add("activo");

    const errBox = document.getElementById("loginErrorMsg");
    if (errBox) {
      if (mensajeError) {
        errBox.textContent = mensajeError;
        errBox.style.display = "block";
      } else {
        errBox.style.display = "none";
      }
    }
  }

  function cerrarModalLogin() {
    const modal = document.getElementById("modalLogin");
    if (modal) modal.classList.remove("activo");
  }

  /**
   * Actualiza el widget de usuario conectado en el encabezado
   */
  function actualizarBarraUsuarioUI() {
    const userContainer = document.getElementById("headerUserWidget");
    if (!userContainer) return;

    const user = API.getUser();
    if (!user) {
      userContainer.innerHTML = `
        <button class="btn btn-outline" style="border-color: rgba(255,255,255,0.4); color: white;" onclick="mostrarModalLogin()">
          🔐 Iniciar Sesión
        </button>
      `;
      aplicarRestriccionesRBAC('lector'); // Por defecto modo lectura si no hay sesión
      return;
    }

    const rolLabels = {
      admin: { label: 'Administrador', class: 'badge-role-admin' },
      pmo: { label: 'Gestor PMO', class: 'badge-role-pmo' },
      lector: { label: 'Lector Directivo', class: 'badge-role-lector' },
    };

    const rolInfo = rolLabels[user.rol] || { label: user.rol, class: 'badge-role-lector' };

    let adminButton = '';
    if (user.rol === 'admin') {
      adminButton = `
        <button class="btn btn-outline btn-sm-header" onclick="abrirModalAdminUsuarios()" title="Gestionar Cuentas y Accesos">
          👥 Usuarios
        </button>
      `;
    }

    userContainer.innerHTML = `
      <div class="user-profile-badge">
        <div class="user-avatar">${(user.nombre_completo || user.username).charAt(0).toUpperCase()}</div>
        <div class="user-info-text">
          <span class="user-name">${user.nombre_completo || user.username}</span>
          <span class="user-role ${rolInfo.class}">${rolInfo.label}</span>
        </div>
      </div>
      ${adminButton}
      <button class="btn btn-outline btn-sm-header btn-logout" onclick="API.Auth.logout()" title="Cerrar Sesión Segura">
        🚪 Salir
      </button>
    `;

    aplicarRestriccionesRBAC(user.rol);
  }

  /**
   * Aplica reglas de interfaz según el rol del usuario (RBAC)
   */
  function aplicarRestriccionesRBAC(rol) {
    document.body.classList.remove('role-admin', 'role-pmo', 'role-lector');
    document.body.classList.add(`role-${rol}`);

    const esLector = rol === 'lector';

    // Ocultar o mostrar botones restringidos
    document.querySelectorAll('.rbac-write').forEach(el => {
      el.style.display = esLector ? 'none' : '';
    });

    const btnCopilot = document.querySelector('.btn-copilot');
    if (btnCopilot) btnCopilot.style.display = esLector ? 'none' : '';

    const btnRestaurar = document.querySelector('label[title="Restaurar backup previo"]');
    if (btnRestaurar) btnRestaurar.style.display = esLector ? 'none' : '';

    const btnNuevoProj = document.querySelector('.btn-primary[onclick*="abrirModalProyecto"]');
    if (btnNuevoProj) btnNuevoProj.style.display = esLector ? 'none' : '';
  }

  /**
   * Procesa el envío del formulario de Login
   */
  async function procesarLogin(e) {
    if (e) e.preventDefault();
    const userField = document.getElementById("loginUsername");
    const passField = document.getElementById("loginPassword");
    const errBox = document.getElementById("loginErrorMsg");
    const submitBtn = document.getElementById("btnLoginSubmit");

    const username = userField ? userField.value.trim() : "";
    const password = passField ? passField.value : "";

    if (!username || !password) {
      if (errBox) {
        errBox.textContent = "Por favor ingrese su usuario y contraseña.";
        errBox.style.display = "block";
      }
      return;
    }

    try {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = "Verificando credenciales...";
      }
      if (errBox) errBox.style.display = "none";

      const res = await API.Auth.login(username, password);

      cerrarModalLogin();
      actualizarBarraUsuarioUI();
      mostrarToast(`Bienvenido/a, ${res.user.nombre_completo}`, "success");

      // Recargar proyectos desde el servidor
      if (typeof cargarProyectos === 'function') {
        await cargarProyectos();
      }
      if (typeof renderPMO === 'function') renderPMO(true);
      if (typeof renderDashboard === 'function') renderDashboard();
      if (typeof renderPlanner === 'function') renderPlanner();

    } catch (err) {
      if (errBox) {
        errBox.textContent = err.message || "Usuario o contraseña incorrectos.";
        errBox.style.display = "block";
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = "Ingresar al Sistema";
      }
    }
  }

  /**
   * Rellena rápidamente credenciales de demostración
   */
  function rellenarLoginDemo(user, pass) {
    const userField = document.getElementById("loginUsername");
    const passField = document.getElementById("loginPassword");
    if (userField) userField.value = user;
    if (passField) passField.value = pass;
    const errBox = document.getElementById("loginErrorMsg");
    if (errBox) errBox.style.display = "none";
  }

  // ----------------------------------------------------
  // Modal de Administración de Usuarios (Solo Admin)
  // ----------------------------------------------------
  async function abrirModalAdminUsuarios() {
    if (!API.hasRole('admin')) {
      alert('Solo los administradores tienen acceso a la gestión de usuarios.');
      return;
    }

    const modal = document.getElementById("modalAdminUsuarios");
    if (modal) modal.classList.add("activo");
    await cargarListaUsuariosAdmin();
  }

  function cerrarModalAdminUsuarios() {
    const modal = document.getElementById("modalAdminUsuarios");
    if (modal) modal.classList.remove("activo");
  }

  async function cargarListaUsuariosAdmin() {
    const tbody = document.getElementById("tablaUsuariosBody");
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 20px;">Cargando usuarios...</td></tr>`;

    try {
      const usuarios = await API.Admin.getUsuarios();
      if (!Array.isArray(usuarios) || usuarios.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 20px;">No hay usuarios registrados.</td></tr>`;
        return;
      }

      const rolChips = {
        admin: '<span class="badge-role-admin">Admin</span>',
        pmo: '<span class="badge-role-pmo">PMO</span>',
        lector: '<span class="badge-role-lector">Lector</span>',
      };

      tbody.innerHTML = usuarios.map(u => `
        <tr>
          <td><strong>#${u.id}</strong></td>
          <td>${escapeHtml(u.nombre_completo)}</td>
          <td><code>${escapeHtml(u.username)}</code></td>
          <td>${escapeHtml(u.email)}</td>
          <td>${rolChips[u.rol] || u.rol}</td>
          <td>
            <span class="status-indicator ${u.activo ? 'status-active' : 'status-inactive'}">
              ${u.activo ? 'Activo' : 'Inactivo'}
            </span>
          </td>
          <td style="text-align: right;">
            <button class="btn btn-outline" style="padding: 3px 8px; font-size: 11px;" onclick="cambiarEstadoUsuario(${u.id}, ${!u.activo})">
              ${u.activo ? 'Desactivar' : 'Activar'}
            </button>
            <button class="btn btn-outline" style="padding: 3px 8px; font-size: 11px;" onclick="resetearClaveUsuario(${u.id}, '${escapeHtml(u.username)}')">
              🔑 Reset Clave
            </button>
          </td>
        </tr>
      `).join('');
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="6" style="color: red; text-align:center; padding: 20px;">Error al cargar usuarios: ${err.message}</td></tr>`;
    }
  }

  async function cambiarEstadoUsuario(id, nuevoEstado) {
    if (!confirm(`¿Desea cambiar el estado del usuario #${id} a ${nuevoEstado ? 'Activo' : 'Inactivo'}?`)) return;
    try {
      await API.Admin.setEstadoUsuario(id, nuevoEstado);
      mostrarToast("Estado de usuario actualizado.", "success");
      await cargarListaUsuariosAdmin();
    } catch (e) {
      alert("Error: " + e.message);
    }
  }

  async function resetearClaveUsuario(id, username) {
    const nueva = prompt(`Ingrese la nueva contraseña temporal para el usuario "${username}" (mínimo 6 caracteres):`);
    if (!nueva) return;
    if (nueva.length < 6) {
      alert("La contraseña debe tener al menos 6 caracteres.");
      return;
    }

    try {
      await API.Admin.resetPassword(id, nueva);
      mostrarToast(`Contraseña actualizada para ${username}.`, "success");
    } catch (e) {
      alert("Error: " + e.message);
    }
  }

  async function crearNuevoUsuarioAdmin(e) {
    e.preventDefault();
    const username = document.getElementById("adminNewUsername").value.trim();
    const email = document.getElementById("adminNewEmail").value.trim();
    const nombreCompleto = document.getElementById("adminNewNombre").value.trim();
    const password = document.getElementById("adminNewPassword").value;
    const rol = document.getElementById("adminNewRol").value;

    try {
      await API.Admin.crearUsuario({ username, email, nombreCompleto, password, rol });
      mostrarToast(`Usuario ${username} creado exitosamente.`, "success");
      document.getElementById("formNuevoUsuarioAdmin").reset();
      await cargarListaUsuariosAdmin();
    } catch (e) {
      alert("Error al crear usuario: " + e.message);
    }
  }

  function escapeHtml(text) {
    if (!text) return "";
    return text.replace(/[&<>"']/g, m => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    })[m]);
  }

  // Inicialización de la sesión al cargar
  window.addEventListener('DOMContentLoaded', async () => {
    actualizarBarraUsuarioUI();

    // Si no está autenticado, solicitar login
    if (!API.isAuthenticated()) {
      mostrarModalLogin();
    } else {
      // Validar token en segundo plano
      try {
        await API.Auth.me();
        actualizarBarraUsuarioUI();
      } catch (e) {
        mostrarModalLogin("Su sesión ha expirado.");
      }
    }
  });

  // Exponer al scope global
  window.mostrarModalLogin = mostrarModalLogin;
  window.cerrarModalLogin = cerrarModalLogin;
  window.procesarLogin = procesarLogin;
  window.rellenarLoginDemo = rellenarLoginDemo;
  window.actualizarBarraUsuarioUI = actualizarBarraUsuarioUI;
  window.abrirModalAdminUsuarios = abrirModalAdminUsuarios;
  window.cerrarModalAdminUsuarios = cerrarModalAdminUsuarios;
  window.cambiarEstadoUsuario = cambiarEstadoUsuario;
  window.resetearClaveUsuario = resetearClaveUsuario;
  window.crearNuevoUsuarioAdmin = crearNuevoUsuarioAdmin;
})(window);
