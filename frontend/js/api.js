// frontend/js/api.js - Cliente API REST Corporativo y Gestión de Sesión (RBAC)

(function(window) {
  // Detección dinámica de la URL base del Backend
  let defaultApiBase = '/api';
  if (window.location.protocol === 'file:') {
    defaultApiBase = 'http://localhost:3000/api';
  } else if (window.location.port && window.location.port !== '80' && window.location.port !== '443') {
    // Si estamos en un puerto de desarrollo no estándar (ej: 8080 o 5500 sin proxy), podemos apuntar a :3000
    // pero si nginx está corriendo en ese puerto, '/api' funciona directamente.
    defaultApiBase = '/api';
  }

  const TOKEN_KEY = 'DASHMCH_JWT_TOKEN';
  const USER_KEY = 'DASHMCH_USER_DATA';
  const LAST_ACTIVITY_KEY = 'DASHMCH_LAST_ACTIVITY';
  const IDLE_TIMEOUT_MS = 20 * 60 * 1000; // 20 minutos de inactividad

  const API = {
    baseUrl: defaultApiBase,

    // Gestión de Tokens y Sesión
    getToken() {
      return localStorage.getItem(TOKEN_KEY);
    },

    touchActivity() {
      if (this.getToken()) {
        localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
      }
    },

    isIdleExpired() {
      if (!this.getToken()) return false;
      const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
      if (!raw) return false;
      const last = parseInt(raw, 10);
      if (isNaN(last)) return false;
      return (Date.now() - last) > IDLE_TIMEOUT_MS;
    },

    setSession(token, user) {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
      localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
    },

    clearSession() {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(LAST_ACTIVITY_KEY);
    },

    getUser() {
      try {
        const u = localStorage.getItem(USER_KEY);
        return u ? JSON.parse(u) : null;
      } catch (e) {
        return null;
      }
    },

    isAuthenticated() {
      return !!this.getToken();
    },

    hasRole(roles) {
      const u = this.getUser();
      if (!u || !u.rol) return false;
      if (typeof roles === 'string') return u.rol === roles;
      if (Array.isArray(roles)) return roles.includes(u.rol);
      return false;
    },

    // Petición HTTP Base con inyección automática de Bearer Token
    async request(endpoint, options = {}) {
      const url = `${this.baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
      const headers = {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      };

      const token = this.getToken();
      if (token) {
        if (this.isIdleExpired()) {
          this.clearSession();
          if (typeof window.onSesionExpirada === 'function') {
            window.onSesionExpirada('Su sesión se cerró automáticamente por inactividad (20 minutos).');
          }
          throw new Error('Sesión expirada por inactividad.');
        }
        this.touchActivity();
        headers['Authorization'] = `Bearer ${token}`;
      }

      try {
        const res = await fetch(url, {
          ...options,
          headers,
        });

        // Si el servidor responde 401 Unauthorized, la sesión expiró o es inválida
        if (res.status === 401) {
          const errData = await res.json().catch(() => ({}));
          this.clearSession();
          if (typeof window.onSesionExpirada === 'function') {
            window.onSesionExpirada(errData.error || 'Su sesión ha expirado. Ingrese nuevamente.');
          }
          throw new Error(errData.error || 'Sesión no autorizada o expirada.');
        }

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Error en la solicitud HTTP ${res.status}`);
        }

        return data;
      } catch (err) {
        console.error(`API Error en [${options.method || 'GET'} ${endpoint}]:`, err);
        throw err;
      }
    },

    // ----------------------------------------------------
    // Endpoints de Autenticación
    // ----------------------------------------------------
    Auth: {
      async login(username, password) {
        const res = await API.request('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        });
        if (res.ok && res.token && res.user) {
          API.setSession(res.token, res.user);
        }
        return res;
      },

      async me() {
        const res = await API.request('/auth/me');
        if (res.ok && res.user) {
          localStorage.setItem(USER_KEY, JSON.stringify(res.user));
        }
        return res.user;
      },

      async cambiarPassword(passwordActual, nuevaPassword) {
        return await API.request('/auth/cambiar-password', {
          method: 'POST',
          body: JSON.stringify({ passwordActual, nuevaPassword }),
        });
      },

      logout() {
        API.clearSession();
        window.location.reload();
      }
    },

    // ----------------------------------------------------
    // Endpoints de Proyectos / Iniciativas
    // ----------------------------------------------------
    Proyectos: {
      async getAll() {
        const res = await API.request('/proyectos');
        return res.data || [];
      },

      async getById(id) {
        const res = await API.request(`/proyectos/${encodeURIComponent(id)}`);
        return res.data;
      },

      async create(proyectoData) {
        const res = await API.request('/proyectos', {
          method: 'POST',
          body: JSON.stringify(proyectoData),
        });
        return res.data;
      },

      async update(id, proyectoData) {
        const res = await API.request(`/proyectos/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify(proyectoData),
        });
        return res.data;
      },

      async updateHitos(id, hitos) {
        const res = await API.request(`/proyectos/${encodeURIComponent(id)}/hitos`, {
          method: 'PATCH',
          body: JSON.stringify({ hitos }),
        });
        return res.data;
      },

      async updateTickets(id, tickets) {
        const res = await API.request(`/proyectos/${encodeURIComponent(id)}/tickets`, {
          method: 'PATCH',
          body: JSON.stringify({ tickets }),
        });
        return res.data;
      },

      async updateGantt(id, gantt) {
        const res = await API.request(`/proyectos/${encodeURIComponent(id)}/gantt`, {
          method: 'PATCH',
          body: JSON.stringify({ gantt }),
        });
        return res.data;
      },

      async delete(id) {
        return await API.request(`/proyectos/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
      },

      async batchImport(items) {
        return await API.request('/proyectos/batch-import', {
          method: 'POST',
          body: JSON.stringify(items),
        });
      }
    },

    // ----------------------------------------------------
    // Endpoints de Administración (Solo Administrador)
    // ----------------------------------------------------
    Admin: {
      async getUsuarios() {
        const res = await API.request('/admin/usuarios');
        return res.data || [];
      },

      async crearUsuario(usuarioData) {
        return await API.request('/admin/usuarios', {
          method: 'POST',
          body: JSON.stringify(usuarioData),
        });
      },

      async setEstadoUsuario(id, activo) {
        return await API.request(`/admin/usuarios/${id}/estado`, {
          method: 'PUT',
          body: JSON.stringify({ activo }),
        });
      },

      async resetPassword(id, nuevaPassword) {
        return await API.request(`/admin/usuarios/${id}/reset-password`, {
          method: 'PUT',
          body: JSON.stringify({ nuevaPassword }),
        });
      },

      async getAuditoria(limit = 100) {
        const res = await API.request(`/admin/auditoria?limit=${limit}`);
        return res.data || [];
      }
    }
  };

  window.API = API;
})(window);
