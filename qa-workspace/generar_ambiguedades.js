const fs = require("fs");
const path = require("path");
const {
  Document,
  Packer,
  Paragraph,
  Table,
  TableRow,
  TableCell,
  TextRun,
  HeadingLevel,
  AlignmentType,
  WidthType,
  BorderStyle,
  PageBreak
} = require("docx");

const inputPath = String.raw`C:\Dev\qa-workspace\salida\Base_de_pruebas.md`;
const outputPath = String.raw`C:\Dev\qa-workspace\salida\Ambigüedades.docx`;
const md = fs.readFileSync(inputPath, "utf8");

function extractTable(sectionTitle, nextTitle) {
  const start = md.indexOf(sectionTitle);
  if (start < 0) return [];
  let end = nextTitle ? md.indexOf(nextTitle, start + sectionTitle.length) : md.length;
  if (end < 0) end = md.length;
  const chunk = md.slice(start, end);
  const lines = chunk.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const sepIndex = lines.findIndex(l => /^\|.*\|$/.test(l));
  if (sepIndex < 0) return [];
  const header = lines[sepIndex].split("|").slice(1,-1).map(s => s.trim());
  const rows = [];
  for (let i = sepIndex + 1; i < lines.length; i++) {
    if (!/^\|.*\|$/.test(lines[i]) || /^\|\s*:?-/.test(lines[i])) continue;
    const vals = lines[i].split("|").slice(1,-1).map(s => s.trim());
    if (vals.length === header.length) {
      const obj = {};
      header.forEach((h, idx) => obj[h] = vals[idx]);
      rows.push(obj);
    }
  }
  return rows;
}

const summary = {};
for (const key of ["Tipo","Objetivo","Fuente principal","Documento complementario"]) {
  const re = new RegExp("\\*\\*" + key + ":\\*\\*\\s*(.+)");
  const m = md.match(re);
  summary[key] = m ? m[1].trim() : "Por confirmar";
}

const findings = extractTable("## 7. Hallazgos de Calidad", "## 8. Preguntas");
const testability = extractTable("## 5. Análisis de Testabilidad", "## 6. Requerimientos");

const order = { "Bloqueante": 0, "Alta": 1, "Media": 2, "Baja": 3, "Por confirmar": 4 };
findings.sort((a,b) => (order[a.Severidad] ?? 4) - (order[b.Severidad] ?? 4));

function heading(text, level=1) {
  return new Paragraph({ text, heading: level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2, keepNext: true });
}

function paragraph(text, boldLabel) {
  if (!boldLabel) return new Paragraph({ children: [new TextRun(text)] });
  return new Paragraph({ children: [new TextRun({ text: boldLabel, bold: true }), new TextRun(text)] });
}

function simpleTable(headers, rows) {
  const border = { style: BorderStyle.SINGLE, size: 4, color: "B7C9E2" };
  const borders = { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border };
  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map(h => new TableCell({
      borders,
      width: { size: 100 / headers.length, type: WidthType.PERCENTAGE },
      margins: { top: 100, bottom: 100, left: 100, right: 100 },
      children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, color: "FFFFFF" })], alignment: AlignmentType.CENTER })],
      shading: { fill: "1F4E78" }
    }))
  });
  const body = rows.map(row => new TableRow({
    children: headers.map(h => new TableCell({
      borders,
      margins: { top: 80, bottom: 80, left: 80, right: 80 },
      children: [new Paragraph(String(row[h] || "Por confirmar"))]
    }))
  }));
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...body]
  });
}

const counts = {};
for (const f of findings) {
  const s = f.Severidad || "Por confirmar";
  counts[s] = (counts[s] || 0) + 1;
}
const severityText = ["Bloqueante","Alta","Media","Baja","Por confirmar"]
  .filter(s => counts[s])
  .map(s => `${s}: ${counts[s]}`)
  .join(" | ") || "Por confirmar";

const alta = testability.filter(r => r.Testabilidad === "Alta").length;
const media = testability.filter(r => r.Testabilidad === "Media").length;
const baja = testability.filter(r => r.Testabilidad === "Baja").length;
const testabilityLevel = `Predominantemente Alta (${alta} Alta, ${media} Media${baja ? `, ${baja} Baja` : ""})`;

const children = [];
children.push(new Paragraph({
  alignment: AlignmentType.CENTER,
  spacing: { after: 300 },
  children: [new TextRun({ text: "Análisis de Ambigüedades y Riesgos Documentales", bold: true, size: 36, color: "1F4E78" })]
}));

children.push(heading("1. Resumen Ejecutivo"));
children.push(paragraph("Nombre del documento analizado: ", "Nombre del documento analizado: ").children ? null : null);
// Avoid null paragraphs by replacing the accidental entry.
children.pop();
children.push(paragraph("", ""));

// Rebuild concise summary paragraphs cleanly.
children[children.length - 1] = paragraph(`Nombre del documento analizado: ${summary["Fuente principal"]}`);
children.push(paragraph(`Documento complementario: ${summary["Documento complementario"]}`));
children.push(paragraph(`Tipo: ${summary["Tipo"]}`));
children.push(paragraph(`Objetivo funcional: ${summary["Objetivo"]}`));
children.push(paragraph(`Nivel general de calidad documental: Por confirmar`));
children.push(paragraph(`Nivel general de testabilidad: ${testabilityLevel}`));
children.push(paragraph(`Total de hallazgos: ${findings.length}`));
children.push(paragraph(`Total por severidad: ${severityText}`));

children.push(heading("2. Hallazgos"));
for (const f of findings) {
  children.push(heading(`${f.ID} — ${f.Tipo} — Severidad: ${f.Severidad || "Por confirmar"}`, 2));
  children.push(paragraph(`Tipo de defecto ISTQB: ${f.Tipo || "Por confirmar"}`));
  children.push(paragraph(`Ubicación: Por confirmar`));
  children.push(paragraph(`Texto original: Por confirmar`));
  children.push(paragraph(`Descripción del problema: ${f.Descripción || "Por confirmar"}`));
  children.push(paragraph(`Impacto en negocio: Por confirmar`));
  children.push(paragraph(`Impacto en pruebas: ${f["Impacto en Pruebas"] || "Por confirmar"}`));
  children.push(paragraph(`Riesgo asociado: ${f.Severidad ? `Severidad reportada ${f.Severidad}` : "Por confirmar"}`));
  let question = "Por confirmar";
  if (f.ID === "HQ-002") question = "¿La prevalencia definitiva corresponde al documento complementario y cuál es la respuesta exacta tras recargar?";
  if (f.ID === "HQ-003") question = "¿Cuál es el esquema exacto de startParameters y las propiedades válidas de parameters?";
  if (f.ID === "HQ-004") question = "¿Qué métrica y umbral confirman que no disminuye el rendimiento?";
  if (f.ID === "HQ-005") question = "¿Qué versiones concretas de Internet Explorer/Edge heredado están dentro del alcance?";
  if (f.ID === "HQ-006") question = "Por confirmar";
  children.push(paragraph(`Pregunta para aclaración: ${question}`));
}

children.push(heading("3. Problemas de Testabilidad"));
const testRows = testability.map(r => ({
  RF: r.RF,
  "Problema detectado": r["Qué Falta"] === "Ninguna" ? "Por confirmar" : r["Qué Falta"],
  "Información faltante": r["Qué Falta"] || "Por confirmar",
  Impacto: `Riesgo ${r.Riesgo || "Por confirmar"}; Testabilidad ${r.Testabilidad || "Por confirmar"}`,
  "Acción requerida": "Por confirmar"
}));
children.push(simpleTable(["RF","Problema detectado","Información faltante","Impacto","Acción requerida"], testRows));

children.push(heading("4. Contradicciones Detectadas"));
children.push(heading("HQ-002 — Contradicción aparente", 2));
children.push(paragraph(`Fragmento A: Por confirmar — El Doc 1 deja pendiente el resultado observable de una cookie alterada.`));
children.push(paragraph(`Fragmento B: Doc 2 define 401 en Apps, 403 en Bizagi y nuevo login.`));
children.push(paragraph(`Motivo del conflicto: El documento fuente declara el resultado pendiente mientras el complementario define un comportamiento específico.`));
children.push(paragraph(`Riesgo generado: Impacto en pruebas: usar el Doc 2 como criterio complementario y confirmar prevalencia.`));

children.push(heading("5. Omisiones Detectadas"));
children.push(heading("Reglas de negocio faltantes", 2));
children.push(paragraph("Por confirmar"));
children.push(heading("Validaciones faltantes", 2));
children.push(paragraph("Esquema detallado de startParameters y contenido interno de parameters. Severidad reportada: Media."));
children.push(heading("Roles faltantes", 2));
children.push(paragraph("Por confirmar"));
children.push(heading("Estados faltantes", 2));
children.push(paragraph("Resultado observable posterior a una cookie alterada: Por confirmar. Estado visual posterior al cierre: Por confirmar."));
children.push(heading("Excepciones faltantes", 2));
children.push(paragraph("Por confirmar"));
children.push(heading("Límites no definidos", 2));
children.push(paragraph("Métrica y umbral de rendimiento no definidos; severidad reportada: Media."));
children.push(paragraph("Versiones exactas de navegadores heredados no especificadas; severidad reportada: Baja."));

children.push(heading("6. Términos Sin Definir"));
children.push(simpleTable(["Término","Ubicación","Impacto","Acción recomendada"], [
  { Término:"startParameters", Ubicación:"Por confirmar", Impacto:"HQ-003 / Media: impide diseñar límites completos de payload.", "Acción recomendada":"Por confirmar" },
  { Término:"parameters — estructura interna", Ubicación:"Por confirmar", Impacto:"HQ-003 / Media: impide diseñar límites completos de payload.", "Acción recomendada":"Por confirmar" },
  { Término:"Métrica y umbral de rendimiento", Ubicación:"Por confirmar", Impacto:"HQ-004 / Media: solo permite validar ausencia de degradación sin base cuantificable.", "Acción recomendada":"Por confirmar" },
  { Término:"Versiones de Internet Explorer/Edge heredado", Ubicación:"Por confirmar", Impacto:"HQ-005 / Baja: limita la selección exacta del entorno.", "Acción recomendada":"Por confirmar" }
]));

children.push(heading("7. Riesgos para QA"));
children.push(heading("Riesgos de diseño de pruebas", 2));
children.push(paragraph("HQ-003: no se puede diseñar límites completos para el payload. HQ-004: no existe base cuantificable para rendimiento. HQ-005: no se puede seleccionar exactamente el entorno de navegadores heredados."));
children.push(heading("Riesgos de ejecución", 2));
children.push(paragraph("HQ-006: debe verificarse que el endpoint de depuración no sea accesible. HQ-002: el resultado observable de una cookie alterada requiere confirmación de prevalencia."));
children.push(heading("Riesgos de trazabilidad", 2));
children.push(paragraph("HQ-002: el Doc 1 declara el resultado pendiente y el Doc 2 define resultados específicos; prevalencia por confirmar."));
children.push(heading("Riesgos de aceptación", 2));
children.push(paragraph("HQ-001: el diseño visual está pendiente y no existe Figma. HQ-002: el criterio definitivo para cookie alterada está pendiente de prevalencia."));
children.push(paragraph("Pruebas bloqueadas: Por confirmar."));
children.push(paragraph("Resultados esperados no determinables: Resultado observable exacto tras una cookie alterada; umbral cuantificable de rendimiento; por confirmar."));
children.push(paragraph("Criterios de aceptación ambiguos: HQ-002 y criterios asociados a cookie alterada; HQ-001 no afecta pruebas funcionales y de seguridad según el hallazgo."));

children.push(heading("8. Plan de Corrección Recomendado"));
for (const f of findings) {
  children.push(heading(`${f.ID} — ${f.Severidad || "Por confirmar"}`, 2));
  children.push(paragraph(`Problema: ${f.Descripción || "Por confirmar"}`));
  children.push(paragraph(`Beneficio esperado: ${f["Impacto en Pruebas"] || "Por confirmar"}`));
  children.push(paragraph(`Área responsable: Por confirmar`));
}

children.push(heading("9. Preguntas para el Cliente"));
const questionsSection = md.slice(md.indexOf("## 8. Preguntas para el Cliente"), md.indexOf("## 9. Entrada", md.indexOf("## 8. Preguntas")));
const questionGroups = [];
let current = null;
for (const line of questionsSection.split(/\r?\n/)) {
  const h = line.match(/^###\s+(.+)$/);
  if (h) {
    current = { title:h[1], bullets:[] };
    questionGroups.push(current);
  } else {
    const q = line.match(/^-\s+(.+)$/);
    if (q && current) current.bullets.push(q[1]);
  }
}
for (const g of questionGroups) {
  children.push(heading(g.title, 2));
  for (const q of g.bullets) children.push(new Paragraph({ text: q, bullet: { level: 0 } }));
}

const doc = new Document({
  creator: "QA",
  title: "Análisis de Ambigüedades y Riesgos Documentales",
  description: "Documento ejecutivo construido exclusivamente desde la salida existente de análisis documental.",
  sections: [{
    properties: {},
    children
  }]
});

Packer.toBuffer(doc).then(buf => {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, buf);
  if (!fs.existsSync(outputPath)) throw new Error("No se pudo verificar la creación del archivo.");
  console.log(outputPath);
}).catch(err => {
  console.error(err);
  process.exit(1);
});
