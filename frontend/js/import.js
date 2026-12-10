// js/import.js - Importación Inteligente de Proyectos y Requerimientos de Copilot

function abrirModalImportar() {
  if (typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    alert("Acceso denegado: Su rol de solo lectura no tiene permisos para importar iniciativas.");
    return;
  }
  const modal = document.getElementById("modalImportar");
  if (modal) {
    document.getElementById("copilotJsonInput").value = "";
    modal.classList.add("activo");
  }
}

function cerrarModalImportar() {
  const modal = document.getElementById("modalImportar");
  if (modal) modal.classList.remove("activo");
}

function procesarImportacionCopilot() {
  if (typeof window.API !== "undefined" && !window.API.hasRole(['admin', 'pmo'])) {
    alert("Acceso denegado: Su rol de solo lectura no tiene permisos para importar iniciativas.");
    return;
  }
  const rawText = document.getElementById("copilotJsonInput").value.trim();
  if (!rawText) {
    alert("Por favor pega la respuesta o JSON de Copilot.");
    return;
  }

  try {
    const proyectosParsed = extraerJSONDeTexto(rawText);

    if (!proyectosParsed || (Array.isArray(proyectosParsed) && proyectosParsed.length === 0)) {
      throw new Error("No se detectó una estructura válida en el texto ingresado.");
    }

    const listaAProcesar = Array.isArray(proyectosParsed) ? proyectosParsed : [proyectosParsed];
    let agregados = 0;
    let actualizados = 0;

    listaAProcesar.forEach(item => {
      if (!item.proyecto) {
        return;
      }

      // Buscar si ya existe por nombre
      const indiceExistente = proyectos.findIndex(
        p => (p.proyecto || "").toLowerCase() === item.proyecto.toLowerCase()
      );

      const nuevoProyecto = {
        id: item.id || (indiceExistente !== -1 ? proyectos[indiceExistente].id : generarId()),
        codigo: item.codigo || (indiceExistente !== -1 ? proyectos[indiceExistente].codigo : (typeof generarNuevoCodigo === "function" ? generarNuevoCodigo() : "")),
        proyecto: item.proyecto,
        tipo: item.tipo || "Desarrollo",
        area: item.area || "General",
        fecha: item.fecha || new Date().toISOString().split("T")[0],
        fechaLimite: item.fechaLimite || (indiceExistente !== -1 ? proyectos[indiceExistente].fechaLimite : ""),
        expediente: item.expediente || (indiceExistente !== -1 ? proyectos[indiceExistente].expediente : ""),
        estado: typeof normalizarEstado === "function" ? normalizarEstado(item.estado) : (item.estado || "Relevamiento"),
        prioridad: item.prioridad || "Media",
        complejidad: item.complejidad || "Media",
        solicitante: item.solicitante || (indiceExistente !== -1 ? proyectos[indiceExistente].solicitante : ""),
        responsable: item.responsable || (indiceExistente !== -1 ? proyectos[indiceExistente].responsable : ""),
        dependencias: item.dependencias || (indiceExistente !== -1 ? proyectos[indiceExistente].dependencias : ""),
        proveedorExterno: item.proveedorExterno || (indiceExistente !== -1 ? proyectos[indiceExistente].proveedorExterno : ""),
        riesgos: item.riesgos || (indiceExistente !== -1 ? proyectos[indiceExistente].riesgos : ""),
        proximoHito: item.proximoHito || (indiceExistente !== -1 ? proyectos[indiceExistente].proximoHito : ""),
        proximoPaso: item.proximoPaso || (indiceExistente !== -1 ? proyectos[indiceExistente].proximoPaso : ""),
        descripcion: item.descripcion || (indiceExistente !== -1 ? proyectos[indiceExistente].descripcion : ""),
        hitos: item.hitos || (indiceExistente !== -1 && proyectos[indiceExistente].hitos ? proyectos[indiceExistente].hitos : {
          relevamiento: false,
          funcional: false,
          desarrollo: false,
          testeo: false,
          produccion: false
        })
      };

      if (indiceExistente !== -1) {
        proyectos[indiceExistente] = nuevoProyecto;
        actualizados++;
      } else {
        proyectos.push(nuevoProyecto);
        agregados++;
      }
    });

    guardar();
    cerrarModalImportar();

    // Actualizar todas las pantallas
    renderPMO(true);
    renderDashboard();
    renderPlanner();
    if (typeof renderEspacial === "function") {
      const espSec = document.getElementById("espacial");
      if (espSec && espSec.style.display !== "none") renderEspacial();
    }

    mostrarToast(`Importación exitosa: ${agregados} nuevo(s), ${actualizados} actualizado(s).`, "success");

  } catch (err) {
    alert("Error al procesar el JSON: " + err.message + "\n\nAsegúrate de copiar el fragmento JSON generado por Copilot.");
  }
}

// Extrae el objeto o array JSON incluso si viene rodeado de texto explicativo o markdown de Copilot
function extraerJSONDeTexto(texto) {
  try {
    return JSON.parse(texto);
  } catch (e) {}

  const regexCodeBlock = /```(?:json)?\s*([\s\S]*?)\s*```/i;
  const matchCode = texto.match(regexCodeBlock);
  if (matchCode && matchCode[1]) {
    try {
      return JSON.parse(matchCode[1].trim());
    } catch (e) {}
  }

  const primerCorchete = texto.indexOf("[");
  const primerLlave = texto.indexOf("{");
  let inicio = -1;
  let fin = -1;

  if (primerCorchete !== -1 && (primerLlave === -1 || primerCorchete < primerLlave)) {
    inicio = primerCorchete;
    fin = texto.lastIndexOf("]") + 1;
  } else if (primerLlave !== -1) {
    inicio = primerLlave;
    fin = texto.lastIndexOf("}") + 1;
  }

  if (inicio !== -1 && fin > inicio) {
    const posibleJSON = texto.substring(inicio, fin);
    return JSON.parse(posibleJSON);
  }

  throw new Error("Formato JSON no detectado en el texto.");
}

// Copia el prompt en el portapapeles con soporte para Desarrollos, Contrataciones y Oficios / Auditorías
function copiarPromptCopilot() {
  const prompt = `Analiza este correo u oficio y genera exclusivamente un bloque JSON válido con estos campos para mi PMO:
{
  "proyecto": "Nombre claro del proyecto u oficio",
  "tipo": "Desarrollo | Contratación | Licitación | Infraestructura | Cumplimiento Normativo",
  "area": "Área destinataria o solicitante (ej: Empleo, Educación, Trabajo)",
  "fecha": "YYYY-MM-DD",
  "fechaLimite": "YYYY-MM-DD (si aplica plazo judicial o de auditoría)",
  "expediente": "N° de Expediente / Oficio / Nota si existe",
  "estado": "En relevamiento | En análisis funcional | En proceso de contratación | Listo para producción",
  "prioridad": "Alta | Media | Baja",
  "complejidad": "Muy Alta | Alta | Media | Baja",
  "solicitante": "Nombre o área/juzgado que solicita",
  "responsable": "Responsable asignado o equipo técnico",
  "dependencias": "Plataformas o sistemas vinculados separados por coma (ej: Portal Empleo, ARSAT) o vacío si no aplica",
  "proveedorExterno": "Empresa o proveedor externo a cargo (ej: ARSAT, Randstad) o vacío si es interno",
  "riesgos": "Riesgos de plazo o técnicos",
  "proximoHito": "Próxima meta formal",
  "proximoPaso": "Acción inmediata a seguir",
  "descripcion": "Resumen breve del objeto del requerimiento"
}`;

  navigator.clipboard.writeText(prompt).then(() => {
    mostrarToast("¡Prompt para Copilot copiado al portapapeles!", "info");
  }).catch(() => {
    alert("Prompt:\n\n" + prompt);
  });
}
