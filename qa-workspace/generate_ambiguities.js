const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  WidthType, AlignmentType, HeadingLevel, BorderStyle, PageBreak,
  Header, Footer, PageNumber
} = require("docx");

const inputPath = String.raw`C:\Dev\qa-workspace\salida\Base_de_pruebas.md`;
const outputPath = String.raw`C:\Dev\qa-workspace\salida\Ambigüedades.docx`;

const md = fs.readFileSync(inputPath, "utf8");

const paragraphs = [];
function addHeading(text, level = 1) {
  paragraphs.push(new Paragraph({
    heading: level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2,
    children: [new TextRun(text)]
  }));
}
function addParagraph(text, options = {}) {
  paragraphs.push(new Paragraph({
    spacing: { after: 120 },
    children: [new TextRun({ text, bold: options.bold || false, color: options.color })],
  }));
}

function table(headers, rows, widths) {
  const border = { style: BorderStyle.SINGLE, size: 4, color: "B7C9E2" };
  const borders = { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders,
    rows: [
      new TableRow({
        tableHeader: true,
        children: headers.map((h, i) => new TableCell({
          width: widths ? { size: widths[i], type: WidthType.PERCENTAGE } : undefined,
          shading: { fill: "1F4E78" },
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
          children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, color: "FFFFFF" })] })]
        }))
      }),
      ...rows.map((r, ri) => new TableRow({
        children: r.map((c, ci) => new TableCell({
          width: widths ? { size: widths[ci], type: WidthType.PERCENTAGE } : undefined,
          shading: ri % 2 === 0 ? { fill: "F3F6FA" } : undefined,
          margins: { top: 80, bottom: 80, left: 100, right: 100 },
          children: [new Paragraph({ children: [new TextRun(String(c))] })]
        }))
      }))
    ]
  });
}

function parseTableSection(sectionName, nextHeading) {
  const start = md.indexOf(sectionName);
  if (start < 0) return [];
  const end = md.indexOf(nextHeading, start);
  const chunk = md.slice(start, end < 0 ? md.length : end);
  const lines = chunk.split(/\r?\n/).filter(l => l.startsWith("|"));
  if (lines.length < 3) return [];
  const parse = l => l.replace(/^\||\|$/g, "").split("|").map(x => x.trim());
  const headers = parse(lines[0]);
  return lines.slice(2).map(parse).filter(r => r.length === headers.length).map(r => Object.fromEntries(headers.map((h, i) => [h, r[i]])));
}

const findings = parseTableSection("## 8. Hallazgos de Calidad", "## 9. Preguntas para el Cliente")
  .filter(f => /^HQ-(00[1-9]|010|011)$/.test(f.ID));

const testability = parseTableSection("## 6. Análisis de Testabilidad", "## 7. Requerimientos No Funcionales");

const questionByTopic = [];
const qStart = md.indexOf("## 9. Preguntas para el Cliente");
const qEnd = md.indexOf("## 10. Entrada para Generación de Casos", qStart);
if (qStart >= 0) {
  const qChunk = md.slice(qStart, qEnd < 0 ? md.length : qEnd);
  let topic = "Por confirmar";
  let items = [];
  for (const line of qChunk.split(/\r?\n/)) {
    if (/^\*\*.+:\*\*$/.test(line)) {
      if (items.length) questionByTopic.push([topic, items.join("; ")]);
      topic = line.replace(/^\*\*|\:\*\*$/g, "").replace(/\*\*$/, "").trim();
      items = [];
    } else if (line.startsWith("- ")) {
      items.push(line.replace(/^-\s*/, "").trim());
    }
  }
  if (items.length) questionByTopic.push([topic, items.join("; ")]);
}

addHeading("Análisis de Ambigüedades y Riesgos Documentales", 1);
addParagraph("Documento de revisión funcional orientado a la corrección documental y a la preparación de análisis de pruebas.", { bold: false });

addHeading("1. Resumen Ejecutivo", 1);
addParagraph("Nombre del documento analizado: Base de Pruebas.");
addParagraph("Objetivo funcional: Gestionar librerías e íconos SVG personalizados desde Appearance en Apps Editor, consumirlos en controles y navegación durante edición y runtime, y transportarlos en exportaciones e importaciones de BApps.");
addParagraph("Nivel general de calidad documental: Por confirmar.");
addParagraph("Nivel general de testabilidad: Por confirmar.");
addParagraph("Total de hallazgos: " + findings.length + ".");
addParagraph("Total por severidad:");
const severityCounts = {};
for (const f of findings) severityCounts[f.Severidad] = (severityCounts[f.Severidad] || 0) + 1;
for (const sev of ["Bloqueante", "Alta", "Media", "Baja", "Por confirmar"]) {
  if (severityCounts[sev]) addParagraph("- " + sev + ": " + severityCounts[sev] + ".");
}

addHeading("2. Hallazgos", 1);
const questionMap = {};
for (const f of findings) {
  const id = f.ID;
  let q = "Por confirmar";
  if (id === "HQ-001") q = "¿El identificador real es CustomIconsEnabled, customIconsEnabled o ambos según un contexto distinto?";
  if (id === "HQ-002") q = "¿Qué respuestas HTTP y respuestas exactas se esperan para operaciones REST exitosas y fallidas?";
  if (id === "HQ-003") q = "¿Cuáles son los mensajes, claves o textos exactos completos para errores y estados vacíos?";
  if (id === "HQ-004") q = "¿100 KB significa 100.000 bytes o 102.400 bytes?";
  if (id === "HQ-005") q = "¿5 MB significa 5.000.000 bytes o 5.242.880 bytes?";
  if (id === "HQ-006") q = "¿Cuál es el esquema completo de icons-metadata.json?";
  if (id === "HQ-007") q = "¿Existe TTL o condición de invalidación adicional para caché frontend?";
  if (id === "HQ-008") q = "¿Qué códigos HTTP y mensajes se esperan ante autenticación fallida, librería inexistente o ícono inexistente?";
  if (id === "HQ-009") q = "¿Cuál es la longitud máxima y los caracteres válidos o prohibidos para nombres de librería e ícono?";
  if (id === "HQ-010") q = "¿Puede proporcionarse la whitelist completa de elementos y atributos SVG permitidos?";
  if (id === "HQ-011") q = "¿Cómo se resuelven colisiones si un ID nuevo generado coincide con una librería o ícono existente?";
  questionMap[id] = q;

  addHeading(id + " — " + f.Severidad, 2);
  addParagraph("ID: " + id);
  addParagraph("Tipo de defecto ISTQB: " + f.Tipo);
  addParagraph("Ubicación: Por confirmar.");
  addParagraph("Texto original: Por confirmar.");
  addParagraph("Descripción del problema: " + f.Descripción);
  addParagraph("Impacto en negocio: Por confirmar.");
  addParagraph("Impacto en pruebas: " + f["Impacto en Pruebas"]);
  addParagraph("Riesgo asociado: " + (id === "HQ-006" || id === "HQ-010" ? "Alto" : "Por confirmar") + ".");
  addParagraph("Pregunta para aclaración: " + q);
  addParagraph("Fuente: Base de Pruebas.md — tabla “8. Hallazgos de Calidad”, " + id + ".");
  paragraphs.push(new Paragraph({ children: [], spacing: { after: 120 } }));
}

addHeading("3. Problemas de Testabilidad", 1);
if (testability.length) {
  paragraphs.push(table(
    ["RF", "Problema detectado", "Información faltante", "Impacto", "Acción requerida"],
    testability.map(r => [r.RF, r.Testabilidad + "; riesgo " + r.Riesgo, r["Qué Falta"], "Por confirmar", "Por confirmar"]),
    [10, 22, 24, 22, 22]
  ));
} else {
  addParagraph("Por confirmar.");
}

addHeading("4. Contradicciones Detectadas", 1);
paragraphs.push(table(
  ["Fragmento A", "Fragmento B", "Motivo del conflicto", "Riesgo generado"],
  [[
    "CustomIconsEnabled",
    "customIconsEnabled",
    "Diferencia de nomenclatura del feature flag en dos referencias reportadas.",
    "Impide confirmar el identificador exacto y el comportamiento de configuración."
  ]],
  [20, 20, 30, 30]
));

addHeading("5. Omisiones Detectadas", 1);
addHeading("Reglas de negocio faltantes", 2);
addParagraph("Especificación exacta del comportamiento del feature flag y su nombre real: Por confirmar.");
addHeading("Validaciones faltantes", 2);
addParagraph("Longitud máxima y caracteres válidos/prohibidos para nombres de librería e ícono.");
addParagraph("Whitelists completa de elementos y atributos SVG permitidos.");
addParagraph("Definición exacta de 100 KB y 5 MB.");
addHeading("Roles faltantes", 2);
addParagraph("Por confirmar.");
addHeading("Estados faltantes", 2);
addParagraph("TTL o condición de invalidación del caché frontend.");
addParagraph("Comportamiento ante feature deshabilitado.");
addHeading("Excepciones faltantes", 2);
addParagraph("Códigos y mensajes ante OAuth ausente o inválido.");
addParagraph("Códigos y mensajes ante librería o ícono inexistente.");
addParagraph("Comportamiento ante colisiones de IDs durante importación.");
addParagraph("Comportamiento ante referencia huérfana o SVG/metadato faltante.");
addHeading("Límites no definidos", 2);
addParagraph("Longitud máxima de nombres.");
addParagraph("Conversión exacta de KB/MB.");
addParagraph("TTL del caché frontend.");

addHeading("6. Términos Sin Definir", 1);
paragraphs.push(table(
  ["Término", "Ubicación", "Impacto", "Acción recomendada"],
  [
    ["CustomIconsEnabled / customIconsEnabled", "Configuración feature-config.json", "Impide confirmar el identificador exacto.", "Aclarar el nombre real y el contexto de uso."],
    ["100 KB", "RF-013; límites operativos", "Impide fijar el límite exacto en bytes.", "Definir 100.000 o 102.400 bytes."],
    ["5 MB", "RF-013; carga ZIP", "Impide fijar el límite exacto en bytes.", "Definir 5.000.000 o 5.242.880 bytes."],
    ["TTL / invalidación", "RF-016; caché frontend", "Impide definir persistencia temporal exacta.", "Definir TTL y reglas de invalidación."],
    ["Whitelist SVG", "RF-014", "Impide verificar casos seguros y peligrosos.", "Publicar elementos y atributos permitidos."],
    ["icons-metadata.json", "RF-017 / RF-018", "Impide validar exportación e importación.", "Publicar el esquema completo."],
    ["Nombres de librería e ícono", "RF-002 / RF-003 / RF-004", "Impide definir particiones y límites.", "Definir longitud y caracteres válidos/prohibidos."],
    ["Códigos HTTP y respuestas REST", "RF-002 a RF-015", "Impide definir verificaciones técnicas completas.", "Especificar contratos exitosos y fallidos."]
  ],
  [24, 22, 28, 26]
));

addHeading("7. Riesgos para QA", 1);
addHeading("Riesgos de diseño de pruebas", 2);
addParagraph("Las listas de límites, nombres y whitelist no permiten fijar todas las particiones y valores límite.");
addParagraph("Los esquemas de respuestas y `icons-metadata.json` no permiten diseñar verificaciones completas sin inferencias.");
addHeading("Riesgos de ejecución", 2);
addParagraph("Los resultados esperados ante autenticación fallida, entidades inexistentes y respuestas REST no están determinados.");
addParagraph("El límite exacto en bytes de SVG y ZIP no está determinado.");
addHeading("Riesgos de trazabilidad", 2);
addParagraph("El identificador real del feature flag no está confirmado.");
addParagraph("Las colisiones de IDs durante la importación no tienen comportamiento definido.");
addHeading("Riesgos de aceptación", 2);
addParagraph("Los criterios textuales exactos de mensajes y estados vacíos no están definidos.");
addParagraph("Los criterios completos de aceptación de exportación/importación no pueden determinarse sin el esquema de metadata.");

addHeading("Qué pruebas quedan bloqueadas", 2);
addParagraph("Verificación técnica completa de exportación e importación.");
addParagraph("Verificación exhaustiva de SVG seguros y peligrosos.");
addParagraph("Verificación completa de respuestas REST exitosas y negativas.");
addParagraph("Definición exacta de límites binarios de SVG y ZIP.");
addParagraph("Verificación de colisiones de IDs en destinos ya poblados.");

addHeading("Qué resultados esperados no pueden determinarse", 2);
addParagraph("Códigos HTTP y mensajes exactos.");
addParagraph("Esquema completo de `icons-metadata.json`.");
addParagraph("Lista completa de elementos y atributos SVG permitidos.");
addParagraph("Resultado exacto ante el feature flag deshabilitado.");
addParagraph("Resultado exacto ante colisiones de IDs.");

addHeading("Qué criterios de aceptación son ambiguos", 2);
addParagraph("Nombres válidos y duplicados.");
addParagraph("Tamaño exacto en KB y MB.");
addParagraph("Comportamiento del caché.");
addParagraph("Mensajes y traducciones.");
addParagraph("Metadata de exportación e importación.");

addHeading("8. Plan de Corrección Recomendado", 1);
paragraphs.push(table(
  ["Problema", "Beneficio esperado", "Área responsable", "Prioridad"],
  [
    ["Confirmar el identificador real del feature flag y el comportamiento al deshabilitarlo.", "Eliminar la ambigüedad de configuración y establecer pruebas de RF-012.", "Por confirmar", "Por confirmar"],
    ["Publicar el esquema completo de icons-metadata.json.", "Permitir verificar exportación e importación sin inferencias.", "Por confirmar", "Por confirmar"],
    ["Publicar la whitelist completa de SVG.", "Completar las pruebas positivas y negativas de sanitización.", "Por confirmar", "Por confirmar"],
    ["Definir códigos HTTP, respuestas y mensajes REST.", "Determinar resultados técnicos y criterios de aceptación.", "Por confirmar", "Por confirmar"],
    ["Definir longitud y caracteres permitidos para nombres.", "Completar particiones y límites de nombres.", "Por confirmar", "Por confirmar"],
    ["Definir 100 KB y 5 MB en bytes.", "Establecer límites exactos y casos en frontera.", "Por confirmar", "Por confirmar"],
    ["Definir TTL e invalidación del caché frontend.", "Completar pruebas de estados, concurrencia y persistencia.", "Por confirmar", "Por confirmar"],
    ["Definir autenticación fallida y entidades inexistentes.", "Completar pruebas negativas REST.", "Por confirmar", "Por confirmar"],
    ["Definir colisiones de IDs durante importación.", "Completar remapeos en destinos ya poblados.", "Por confirmar", "Por confirmar"]
  ],
  [32, 30, 19, 19]
));

addHeading("9. Preguntas para el Cliente", 1);
if (questionByTopic.length) {
  for (const [topic, text] of questionByTopic) {
    addHeading(topic, 2);
    for (const q of text.split("; ")) addParagraph("- " + q);
  }
} else {
  addParagraph("Por confirmar.");
}

addHeading("Conclusión", 1);
addParagraph("El documento no posee suficiente calidad para generar una Base de Pruebas confiable hasta aclarar los hallazgos y omisiones identificados en la salida proporcionada.");

const doc = new Document({
  creator: "QA - Análisis documental ISTQB",
  title: "Análisis de Ambigüedades y Riesgos Documentales",
  subject: "Revisión de ambigüedades y riesgos documentales",
  sections: [{
    properties: {
      page: { margin: { top: 720, right: 720, bottom: 720, left: 720 } }
    },
    headers: {
      default: new Header({ children: [new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [new TextRun({ text: "Análisis de Ambigüedades y Riesgos Documentales", color: "6B7280", size: 18 })]
      })] })
    },
    footers: {
      default: new Footer({ children: [new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: "Página " }), new TextRun({ children: [PageNumber.CURRENT] }), new TextRun({ text: " de " }), new TextRun({ children: [PageNumber.TOTAL_PAGES] })]
      })] })
    },
    children: paragraphs
  }]
});

Packer.toBuffer(doc).then(buffer => {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, buffer);
  if (!fs.existsSync(outputPath)) throw new Error("No se pudo crear el archivo");
  console.log(outputPath);
  console.log("OK");
});
