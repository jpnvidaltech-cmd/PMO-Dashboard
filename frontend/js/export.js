// js/export.js - Exportaciones a Excel, CSV y Gestión de Copias de Seguridad

function exportarExcel() {
  if (typeof XLSX === "undefined") {
    alert("Cargando librería SheetJS, por favor reintenta en un instante.");
    return;
  }

  if (proyectos.length === 0) {
    alert("No hay proyectos cargados para exportar.");
    return;
  }

  // Mapear campos amigables para Excel con todos los atributos e hitos
  const datosExcel = proyectos.map((p, index) => {
    const esDesarrollo = (p.tipo || "").toLowerCase() === "desarrollo";
    const codigo = p.codigo || (typeof obtenerCodigoId === "function" ? obtenerCodigoId(p, index) : `REQ-${index + 1}`);
    return {
      "ID": codigo,
      "Proyecto / Requerimiento": p.proyecto || "",
      "N° Expediente / Oficio": p.expediente || "",
      "Tipo": p.tipo || "",
      "Área": p.area || "",
      "Fecha Ingreso": p.fecha || "",
      "Fecha Límite / Vencimiento": p.fechaLimite || "",
      "Estado": p.estado || "",
      "Prioridad": p.prioridad || "",
      "Complejidad": p.complejidad || "",
      "Solicitante": p.solicitante || "",
      "Responsable": p.responsable || "",
      "Plataformas / Sistemas": p.dependencias || "",
      "Proveedor Externo": p.proveedorExterno || "",
      "Riesgos": p.riesgos || "",
      "Próximo Hito": p.proximoHito || "",
      "Próximo Paso": p.proximoPaso || "",
      "Tickets Sistemas": Array.isArray(p.tickets) ? p.tickets.join(", ") : (p.tickets || ""),
      "Tema Director": p.destacadoDirector ? "Sí" : "No",
      "Descripción / Alcance y Notas": p.descripcion || "",
      "Fase 1": p.hitos && p.hitos.relevamiento ? "Completado" : "Pendiente",
      "Fase 2": p.hitos && p.hitos.funcional ? "Completado" : "Pendiente",
      "Fase 3": p.hitos && p.hitos.desarrollo ? "Completado" : "Pendiente",
      "Fase 4": esDesarrollo ? (p.hitos && p.hitos.testeo ? "Completado" : "Pendiente") : (p.hitos && p.hitos.testeo ? "Completado" : "Pendiente"),
      "Fase 5": p.hitos && p.hitos.produccion ? "Completado" : "Pendiente",
      "Tareas Adicionales": (p.hitos && Array.isArray(p.hitos.extras) && p.hitos.extras.length > 0)
        ? `${p.hitos.extras.filter(t => t.done).length}/${p.hitos.extras.length} (${p.hitos.extras.map(t => `${t.done ? '✓' : '○'} ${t.label}`).join('; ')})`
        : "-"
    };
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(datosExcel);

  // Ajustar anchos de columnas automáticamente
  const wscols = [
    { wch: 10 }, // ID
    { wch: 38 }, // Proyecto
    { wch: 28 }, // N° Expediente
    { wch: 20 }, // Tipo
    { wch: 18 }, // Área
    { wch: 14 }, // Fecha Ingreso
    { wch: 16 }, // Fecha Límite
    { wch: 26 }, // Estado
    { wch: 12 }, // Prioridad
    { wch: 14 }, // Complejidad
    { wch: 25 }, // Solicitante
    { wch: 28 }, // Responsable
    { wch: 25 }, // Dependencias
    { wch: 25 }, // Riesgos
    { wch: 24 }, // Próximo Hito
    { wch: 35 }, // Próximo Paso
    { wch: 22 }, // Tickets Sistemas
    { wch: 15 }, // Tema Director
    { wch: 45 }, // Descripción
    { wch: 18 }, // Fase 1
    { wch: 18 }, // Fase 2
    { wch: 18 }, // Fase 3
    { wch: 18 }, // Fase 4
    { wch: 20 }  // Fase 5
  ];
  ws["!cols"] = wscols;

  XLSX.utils.book_append_sheet(wb, ws, "PMO Cartera Proyectos");
  
  const fechaHoy = new Date().toISOString().split("T")[0];
  XLSX.writeFile(wb, `PMO_Cartera_${fechaHoy}.xlsx`);
  mostrarToast("Archivo Excel generado con éxito.", "success");
}

function exportarCSV() {
  if (proyectos.length === 0) {
    alert("No hay proyectos cargados para exportar.");
    return;
  }

  let csv = "\uFEFF"; // Byte Order Mark para compatibilidad UTF-8 en Excel
  csv += "ID;Proyecto;Expediente;Tipo;Area;Fecha;FechaLimite;Estado;Prioridad;Complejidad;Solicitante;Responsable;Dependencias;Riesgos;ProximoHito;ProximoPaso;Tickets;TemaDirector;Descripcion\n";

  proyectos.forEach((p, index) => {
    const escapar = val => `"${(val || "").toString().replace(/"/g, '""')}"`;
    const codigo = p.codigo || (typeof obtenerCodigoId === "function" ? obtenerCodigoId(p, index) : "");
    csv += [
      escapar(codigo),
      escapar(p.proyecto),
      escapar(p.expediente),
      escapar(p.tipo),
      escapar(p.area),
      escapar(p.fecha),
      escapar(p.fechaLimite),
      escapar(p.estado),
      escapar(p.prioridad),
      escapar(p.complejidad),
      escapar(p.solicitante),
      escapar(p.responsable),
      escapar(p.dependencias),
      escapar(p.riesgos),
      escapar(p.proximoHito),
      escapar(p.proximoPaso),
      escapar(Array.isArray(p.tickets) ? p.tickets.join(", ") : (p.tickets || "")),
      escapar(p.destacadoDirector ? "Sí" : "No"),
      escapar(p.descripcion)
    ].join(";") + "\n";
  });

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `PMO_Cartera_${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
  mostrarToast("Archivo CSV descargado.", "success");
}

function backupJSON() {
  const blob = new Blob([JSON.stringify(proyectos, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `PMO_Backup_${new Date().toISOString().split("T")[0]}.json`;
  a.click();
  mostrarToast("Copia de seguridad JSON descargada.", "info");
}

function restaurarJSON(event) {
  if (typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    alert("Acceso denegado: Su rol de solo lectura no tiene permisos para restaurar copias de seguridad.");
    event.target.value = "";
    return;
  }
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      if (Array.isArray(data)) {
        if (confirm(`Se cargarán ${data.length} proyectos del backup. ¿Deseas reemplazar los actuales?`)) {
          proyectos = data;
          guardar();
          renderPMO();
          renderDashboard();
          renderPlanner();
          mostrarToast("Copia de seguridad restaurada correctamente.", "success");
        }
      } else {
        alert("El archivo no contiene un formato de lista válido.");
      }
    } catch (err) {
      alert("Error al leer el archivo JSON: " + err.message);
    }
  };
  reader.readAsText(file);
  event.target.value = "";
}
