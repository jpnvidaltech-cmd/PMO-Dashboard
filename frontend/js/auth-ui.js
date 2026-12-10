// frontend/js/auth-ui.js - Interfaz de Usuario para Autenticación, Sesión y Control de Roles (RBAC)

(function(window) {
  // Manejo de expiración de sesión
  window.onSesionExpirada = function(mensaje) {
    cerrarModalAdminUsuarios();
    cerrarModalAdminAuditoria();
    cerrarModalResetPassword();
    mostrarModalLogin(mensaje || "Su sesión ha expirado. Ingrese nuevamente.");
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
    const adminGroup = document.getElementById("headerAdminGroup");
    if (!userContainer) return;

    const user = API.getUser();
    if (!user) {
      if (adminGroup) {
        adminGroup.innerHTML = "";
        adminGroup.style.display = "none";
      }
      userContainer.innerHTML = `
        <button class="btn-topbar-neutral" onclick="mostrarModalLogin()">
          <span class="material-symbols-outlined">login</span>
          <span>Iniciar Sesión</span>
        </button>
      `;
      aplicarRestriccionesRBAC('lector'); // Por defecto modo lectura si no hay sesión
      return;
    }

    const rolLabels = {
      admin: { label: 'ADMIN', class: 'badge-role-admin' },
      pmo: { label: 'PMO', class: 'badge-role-pmo' },
      lector: { label: 'LECTOR', class: 'badge-role-lector' },
    };

    const rolInfo = rolLabels[user.rol] || { label: user.rol, class: 'badge-role-lector' };

    if (adminGroup) {
      if (user.rol === 'admin') {
        adminGroup.innerHTML = `
          <button type="button" class="topbar-pill-btn" onclick="abrirModalAdminUsuarios()" title="Gestionar Cuentas y Accesos">
            <span class="material-symbols-outlined icon-accent">group</span>
            <span>Usuarios</span>
          </button>
          <button type="button" class="topbar-pill-btn" onclick="abrirModalAdminAuditoria()" title="Ver Log de Auditoría del Sistema">
            <span class="material-symbols-outlined icon-audit">history</span>
            <span>Auditoría</span>
          </button>
        `;
        adminGroup.style.display = "inline-flex";
      } else {
        adminGroup.innerHTML = "";
        adminGroup.style.display = "none";
      }
    }

    userContainer.innerHTML = `
      <div class="user-profile-compact">
        <div class="user-avatar">${(user.nombre_completo || user.username).charAt(0).toUpperCase()}</div>
        <div class="user-info-text">
          <span class="user-name">${user.nombre_completo || user.username}</span>
          <span class="user-role ${rolInfo.class}">${rolInfo.label}</span>
        </div>
      </div>
      <button type="button" class="btn-topbar-logout-icon" onclick="abrirModalCambiarMiPassword()" title="Cambiar Mi Contraseña" aria-label="Cambiar mi contraseña">
        <span class="material-symbols-outlined">key</span>
      </button>
      <button type="button" class="btn-topbar-logout-icon" onclick="API.Auth.logout()" title="Cerrar Sesión Segura" aria-label="Cerrar sesión">
        <span class="material-symbols-outlined">logout</span>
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
    const countPill = document.getElementById("adminUsersCountPill");
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px;">Cargando usuarios...</td></tr>`;

    try {
      const usuarios = await API.Admin.getUsuarios();
      if (countPill) countPill.textContent = `${Array.isArray(usuarios) ? usuarios.length : 0} cuentas`;

      if (!Array.isArray(usuarios) || usuarios.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px;">No hay usuarios registrados.</td></tr>`;
        return;
      }

      const rolChips = {
        admin: '<span class="admin-role-pill badge-role-admin">Admin</span>',
        pmo: '<span class="admin-role-pill badge-role-pmo">PMO</span>',
        lector: '<span class="admin-role-pill badge-role-lector">Lector</span>',
      };

      tbody.innerHTML = usuarios.map(u => {
        const inicial = escapeHtml((u.nombre_completo || u.username || 'U').trim().charAt(0).toUpperCase());
        return `
        <tr>
          <td><span class="input-mono text-muted">#${u.id}</span></td>
          <td>
            <div class="admin-user-cell">
              <span class="admin-user-avatar">${inicial}</span>
              <div>
                <div style="font-weight: 600;">${escapeHtml(u.nombre_completo)}</div>
                <div class="admin-user-meta">@${escapeHtml(u.username)} • ${escapeHtml(u.email)}</div>
              </div>
            </div>
          </td>
          <td>${rolChips[u.rol] || u.rol}</td>
          <td>
            <span class="admin-status-wrap">
              <span class="admin-status-dot ${u.activo ? 'is-active' : 'is-inactive'}"></span>
              <span>${u.activo ? 'Activo' : 'Inactivo'}</span>
            </span>
          </td>
          <td style="text-align: right;">
            <div style="display:inline-flex; gap:6px; align-items:center;">
              <button class="btn btn-outline" style="padding: 4px 10px; font-size: 11px;" onclick="cambiarEstadoUsuario(${u.id}, ${!u.activo})">
                ${u.activo ? 'Desactivar' : 'Activar'}
              </button>
              <button class="btn btn-outline" style="padding: 4px 10px; font-size: 11px; display:inline-flex; align-items:center; gap:4px;" onclick="resetearClaveUsuario(${u.id}, '${escapeHtml(u.username)}')">
                <span class="material-symbols-outlined" style="font-size:14px;">key</span>
                <span>Reset</span>
              </button>
            </div>
          </td>
        </tr>
      `;
      }).join('');
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="5" style="color: #fca5a5; text-align:center; padding: 20px;">Error al cargar usuarios: ${err.message}</td></tr>`;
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

  function validarPoliticaPasswordCliente(pw) {
    if (typeof pw !== "string" || pw.length < 8) {
      return "La contraseña debe tener un mínimo de 8 caracteres.";
    }
    if (!/\d/.test(pw)) {
      return "La contraseña debe incluir al menos un número (0-9).";
    }
    if (!/[^A-Za-z0-9\s]/.test(pw)) {
      return "La contraseña debe incluir al menos un carácter especial (ej: !@#$%...).";
    }
    return null;
  }

  function resetearClaveUsuario(id, username) {
    const modal = document.getElementById("modalResetPasswordAdmin");
    if (!modal) return;
    document.getElementById("resetPassUserId").value = String(id);
    document.getElementById("resetPassTargetLabel").textContent = `@${username}`;
    const inp1 = document.getElementById("resetPassInput1");
    const inp2 = document.getElementById("resetPassInput2");
    if (inp1) { inp1.value = ""; inp1.type = "password"; }
    if (inp2) { inp2.value = ""; inp2.type = "password"; }
    modal.querySelectorAll(".pw-toggle-btn .material-symbols-outlined").forEach(ic => {
      ic.textContent = "visibility";
    });
    evaluarRequisitosPasswordModal();
    modal.classList.add("activo");
    if (inp1) setTimeout(() => inp1.focus(), 50);
  }

  function cerrarModalResetPassword() {
    const modal = document.getElementById("modalResetPasswordAdmin");
    if (modal) modal.classList.remove("activo");
  }

  function toggleVisibilidadPassword(inputId, btn) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const mostrar = inp.type === "password";
    inp.type = mostrar ? "text" : "password";
    const icon = btn?.querySelector(".material-symbols-outlined");
    if (icon) icon.textContent = mostrar ? "visibility_off" : "visibility";
  }

  function actualizarReglaVisual(elId, cumple) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.classList.toggle("is-valid", Boolean(cumple));
    const icon = el.querySelector(".material-symbols-outlined");
    if (icon) icon.textContent = cumple ? "check_circle" : "radio_button_unchecked";
  }

  function evaluarPoliticaYReglas(p1, p2, ruleIds) {
    const okLen = p1.length >= 8;
    const okNum = /\d/.test(p1);
    const okSpec = /[^A-Za-z0-9\s]/.test(p1);
    const okMatch = p1.length > 0 && p1 === p2;

    actualizarReglaVisual(ruleIds.len, okLen);
    actualizarReglaVisual(ruleIds.num, okNum);
    actualizarReglaVisual(ruleIds.spec, okSpec);
    actualizarReglaVisual(ruleIds.match, okMatch);

    return okLen && okNum && okSpec && okMatch;
  }

  function evaluarRequisitosPasswordModal() {
    const p1 = document.getElementById("resetPassInput1")?.value || "";
    const p2 = document.getElementById("resetPassInput2")?.value || "";
    const valido = evaluarPoliticaYReglas(p1, p2, {
      len: "pwRuleLength",
      num: "pwRuleNumber",
      spec: "pwRuleSpecial",
      match: "pwRuleMatch"
    });
    const btn = document.getElementById("btnConfirmarResetPass");
    if (btn) btn.disabled = !valido;
  }

  function abrirModalCambiarMiPassword() {
    const user = API.getUser();
    if (!user) {
      mostrarModalLogin();
      return;
    }
    const modal = document.getElementById("modalCambiarMiPassword");
    if (!modal) return;

    const label = document.getElementById("miPassUserLabel");
    if (label) label.textContent = `@${user.username}`;

    const errBox = document.getElementById("miPassErrorMsg");
    if (errBox) {
      errBox.style.display = "none";
      errBox.textContent = "";
    }

    ["miPassActual", "miPassNueva1", "miPassNueva2"].forEach(id => {
      const inp = document.getElementById(id);
      if (inp) {
        inp.value = "";
        inp.type = "password";
      }
    });
    modal.querySelectorAll(".pw-toggle-btn .material-symbols-outlined").forEach(ic => {
      ic.textContent = "visibility";
    });

    evaluarRequisitosMiPassword();
    modal.classList.add("activo");
    const inpActual = document.getElementById("miPassActual");
    if (inpActual) setTimeout(() => inpActual.focus(), 50);
  }

  function cerrarModalCambiarMiPassword() {
    const modal = document.getElementById("modalCambiarMiPassword");
    if (modal) modal.classList.remove("activo");
  }

  function evaluarRequisitosMiPassword() {
    const actual = document.getElementById("miPassActual")?.value || "";
    const p1 = document.getElementById("miPassNueva1")?.value || "";
    const p2 = document.getElementById("miPassNueva2")?.value || "";
    const valido = evaluarPoliticaYReglas(p1, p2, {
      len: "miPwRuleLength",
      num: "miPwRuleNumber",
      spec: "miPwRuleSpecial",
      match: "miPwRuleMatch"
    });
    const btn = document.getElementById("btnConfirmarMiPass");
    if (btn) btn.disabled = !(actual.length > 0 && valido);
  }

  async function confirmarCambiarMiPassword(e) {
    e.preventDefault();
    const actual = document.getElementById("miPassActual")?.value || "";
    const p1 = document.getElementById("miPassNueva1")?.value || "";
    const p2 = document.getElementById("miPassNueva2")?.value || "";
    const errBox = document.getElementById("miPassErrorMsg");
    const btn = document.getElementById("btnConfirmarMiPass");

    if (errBox) {
      errBox.style.display = "none";
      errBox.textContent = "";
    }

    const errPol = validarPoliticaPasswordCliente(p1);
    if (errPol) {
      if (errBox) { errBox.textContent = errPol; errBox.style.display = "block"; }
      return;
    }
    if (p1 !== p2) {
      if (errBox) { errBox.textContent = "Las contraseñas nuevas no coinciden."; errBox.style.display = "block"; }
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = "Guardando..."; }
    try {
      await API.Auth.cambiarPassword(actual, p1);
      cerrarModalCambiarMiPassword();
      if (typeof mostrarToast === "function") {
        mostrarToast("Tu contraseña ha sido actualizada con éxito.", "success");
      }
    } catch (err) {
      if (errBox) {
        errBox.textContent = err.message || "No se pudo actualizar la contraseña.";
        errBox.style.display = "block";
      }
    } finally {
      if (btn) btn.textContent = "Actualizar Contraseña";
      evaluarRequisitosMiPassword();
    }
  }

  async function confirmarResetPasswordAdmin(e) {
    e.preventDefault();
    const id = document.getElementById("resetPassUserId")?.value;
    const username = document.getElementById("resetPassTargetLabel")?.textContent || "usuario";
    const p1 = document.getElementById("resetPassInput1")?.value || "";
    const p2 = document.getElementById("resetPassInput2")?.value || "";

    const errPol = validarPoliticaPasswordCliente(p1);
    if (errPol) {
      alert(errPol);
      return;
    }
    if (p1 !== p2) {
      alert("Las contraseñas ingresadas no coinciden.");
      return;
    }

    try {
      await API.Admin.resetPassword(id, p1);
      cerrarModalResetPassword();
      mostrarToast(`Contraseña restablecida para ${username}.`, "success");
    } catch (err) {
      alert("Error al restablecer contraseña: " + err.message);
    }
  }

  async function crearNuevoUsuarioAdmin(e) {
    e.preventDefault();
    const username = document.getElementById("adminNewUsername").value.trim();
    const email = document.getElementById("adminNewEmail").value.trim();
    const nombreCompleto = document.getElementById("adminNewNombre").value.trim();
    const password = document.getElementById("adminNewPassword").value;
    const rol = document.getElementById("adminNewRol").value;

    const errPol = validarPoliticaPasswordCliente(password);
    if (errPol) {
      alert(errPol);
      return;
    }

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

  // ----------------------------------------------------
  // Modal de Log de Auditoría (Solo Admin)
  // ----------------------------------------------------
  let cacheAuditoriaAdmin = [];

  async function abrirModalAdminAuditoria() {
    if (!API.hasRole('admin')) {
      alert('Solo los administradores tienen acceso al registro de auditoría.');
      return;
    }

    const modal = document.getElementById("modalAdminAuditoria");
    if (modal) modal.classList.add("activo");
    const filterInput = document.getElementById("adminAuditFilter");
    if (filterInput) filterInput.value = "";
    await cargarListaAuditoriaAdmin();
  }

  function cerrarModalAdminAuditoria() {
    const modal = document.getElementById("modalAdminAuditoria");
    if (modal) modal.classList.remove("activo");
  }

  async function cargarListaAuditoriaAdmin() {
    const tbody = document.getElementById("tablaAuditoriaBody");
    const countPill = document.getElementById("adminAuditCountPill");
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px;">Cargando eventos de auditoría...</td></tr>`;

    try {
      const logs = await API.Admin.getAuditoria(150);
      cacheAuditoriaAdmin = Array.isArray(logs) ? logs : [];
      if (countPill) countPill.textContent = `${cacheAuditoriaAdmin.length} eventos`;
      renderTablaAuditoriaAdmin(cacheAuditoriaAdmin);
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="5" style="color: #fca5a5; text-align:center; padding: 20px;">Error al cargar auditoría: ${escapeHtml(err.message)}</td></tr>`;
    }
  }

  function filtrarTablaAuditoriaAdmin() {
    const q = (document.getElementById("adminAuditFilter")?.value || "").trim().toLowerCase();
    const filtrados = !q
      ? cacheAuditoriaAdmin
      : cacheAuditoriaAdmin.filter(log => {
          const texto = [
            log.username,
            log.accion,
            log.entidad,
            log.entidad_id,
            log.detalles ? JSON.stringify(log.detalles) : ''
          ].join(' ').toLowerCase();
          return texto.includes(q);
        });

    const countPill = document.getElementById("adminAuditCountPill");
    if (countPill) countPill.textContent = `${filtrados.length} eventos`;
    renderTablaAuditoriaAdmin(filtrados);
  }

  function renderTablaAuditoriaAdmin(logs) {
    const tbody = document.getElementById("tablaAuditoriaBody");
    if (!tbody) return;

    if (!Array.isArray(logs) || logs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px;">No se encontraron registros de auditoría.</td></tr>`;
      return;
    }

    tbody.innerHTML = logs.map(log => {
      const fechaFmt = log.created_at
        ? new Date(log.created_at).toLocaleString('es-AR', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit', second: '2-digit'
          })
        : '-';
      const entidadTxt = log.entidad_id ? `${log.entidad} (${log.entidad_id})` : (log.entidad || '-');
      const detallesTxt = log.detalles && Object.keys(log.detalles).length > 0
        ? JSON.stringify(log.detalles)
        : '-';

      return `
        <tr>
          <td><span class="input-mono" style="font-size:11.5px;">${escapeHtml(fechaFmt)}</span></td>
          <td><strong>@${escapeHtml(log.username || 'sistema')}</strong></td>
          <td><span class="admin-audit-action-pill">${escapeHtml(log.accion || '-')}</span></td>
          <td><span class="input-mono" style="font-size:11.5px;">${escapeHtml(entidadTxt)}</span></td>
          <td><div class="admin-audit-details" title="${escapeHtml(detallesTxt)}">${escapeHtml(detallesTxt)}</div></td>
        </tr>
      `;
    }).join('');
  }

  function iniciarMonitorInactividad() {
    let ultimoRegistroLocal = 0;
    const registrarActividad = () => {
      if (!API.isAuthenticated()) return;
      const ahora = Date.now();
      if (ahora - ultimoRegistroLocal > 15000) {
        ultimoRegistroLocal = ahora;
        API.touchActivity();
      }
    };

    ["mousemove", "keydown", "click", "scroll", "touchstart"].forEach(evt => {
      window.addEventListener(evt, registrarActividad, { passive: true });
    });

    const verificarExpiracion = () => {
      if (API.isAuthenticated() && API.isIdleExpired()) {
        API.clearSession();
        window.onSesionExpirada("Su sesión se cerró automáticamente por inactividad (20 minutos).");
      }
    };

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) verificarExpiracion();
    });

    setInterval(verificarExpiracion, 120000);
  }

  // Inicialización de la sesión al cargar
  window.addEventListener('DOMContentLoaded', async () => {
    iniciarMonitorInactividad();
    actualizarBarraUsuarioUI();

    // Si no está autenticado, solicitar login
    if (!API.isAuthenticated()) {
      mostrarModalLogin();
    } else if (API.isIdleExpired()) {
      API.clearSession();
      window.onSesionExpirada("Su sesión se cerró automáticamente por inactividad (20 minutos).");
    } else {
      // Validar token en segundo plano
      try {
        await API.Auth.me();
        API.touchActivity();
        actualizarBarraUsuarioUI();
      } catch (e) {
        mostrarModalLogin(e.message || "Su sesión ha expirado.");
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
  window.abrirModalAdminAuditoria = abrirModalAdminAuditoria;
  window.cerrarModalAdminAuditoria = cerrarModalAdminAuditoria;
  window.cargarListaAuditoriaAdmin = cargarListaAuditoriaAdmin;
  window.filtrarTablaAuditoriaAdmin = filtrarTablaAuditoriaAdmin;
  window.cambiarEstadoUsuario = cambiarEstadoUsuario;
  window.resetearClaveUsuario = resetearClaveUsuario;
  window.cerrarModalResetPassword = cerrarModalResetPassword;
  window.toggleVisibilidadPassword = toggleVisibilidadPassword;
  window.evaluarRequisitosPasswordModal = evaluarRequisitosPasswordModal;
  window.confirmarResetPasswordAdmin = confirmarResetPasswordAdmin;
  window.abrirModalCambiarMiPassword = abrirModalCambiarMiPassword;
  window.cerrarModalCambiarMiPassword = cerrarModalCambiarMiPassword;
  window.evaluarRequisitosMiPassword = evaluarRequisitosMiPassword;
  window.confirmarCambiarMiPassword = confirmarCambiarMiPassword;
  window.crearNuevoUsuarioAdmin = crearNuevoUsuarioAdmin;
})(window);
