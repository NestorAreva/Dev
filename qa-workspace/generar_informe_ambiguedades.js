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
  PageBreak,
  Header,
  Footer,
  PageNumber,
} = require("docx");

const outputDir = "C:\\Dev\\qa-workspace\\salida";
const outputPath = path.join(outputDir, "Ambigüedades.docx");

const findings = [
  {id:"HQ-001",type:"Ambigüedad",location:"RF-005 / RN-002 / Diccionario de datos – Referencia custom",original:'`custom::{libraryId}_{iconId}` frente a `custom::libraryId_iconId`',description:"La fuente de verdad usa llaves en el formato, mientras el documento oficial no las incluye; no se confirma si las llaves son literales o marcadores de posición.",impactB:"No se expresa un impacto de negocio en la salida; el remapeo o la persistencia pueden verse afectados si se interpreta de forma incorrecta.",impactT:"Puede afectar pruebas de formato exacto y remapeo.",risk:"Formatos incompatibles o referencias persistidas/remapeadas de manera incorrecta.",question:"¿Las llaves en `custom::{libraryId}_{iconId}` son literales o marcadores de posición?",severity:"Media"},
  {id:"HQ-002",type:"Omisión",location:"RF-001 / RF-003 / RF-017 / Diccionario de datos – Nombre de librería e Nombre de ícono",original:"Por confirmar",description:"No se especifica longitud mínima/máxima ni caracteres permitidos para nombres de librería e ícono.",impactB:"Por confirmar.",impactT:"Impide diseñar límites completos de entradas.",risk:"Validaciones incompletas y posibles inconsistencias en la unicidad o aceptación de nombres.",question:"¿Cuál es la longitud mínima y máxima y qué caracteres están permitidos o prohibidos?",severity:"Media"},
  {id:"HQ-003",type:"Omisión",location:"RF-011 / RF-014 / Diccionario de datos – JSON de persistencia/exportación",original:"Por confirmar",description:"No se documenta el esquema completo de `icons-metadata.json`, `manifest.json` ni `libraries-index.json`.",impactB:"Por confirmar.",impactT:"Limita la validación estructural de persistencia y exportación.",risk:"Paquetes o índices mal formados podrían no detectar sus relaciones o metadatos.",question:"¿Cuál es el esquema completo de los archivos JSON de persistencia y exportación?",severity:"Media"},
  {id:"HQ-004",type:"Omisión",location:"RF-004 / RF-007 / RF-012 / RF-015",original:"Por confirmar",description:"No se define la respuesta exacta ante cada error HTTP, OAuth o almacenamiento.",impactB:"Por confirmar.",impactT:"Impide verificar mensajes y estados por error.",risk:"Comportamientos de error no verificables ni uniformes.",question:"¿Cuál es la respuesta exacta ante errores HTTP, OAuth y almacenamiento?",severity:"Media"},
  {id:"HQ-005",type:"Omisión",location:"RF-004 / RF-014",original:"Por confirmar",description:"No se especifica TTL, tamaño máximo ni política exacta de caché frontend/backend.",impactB:"Por confirmar.",impactT:"Limita pruebas de caducidad y consistencia.",risk:"Caducidad o invalidación de caché no determinables.",question:"¿Cuál es la duración del caché frontend y backend y cómo se invalida?",severity:"Media"},
  {id:"HQ-006",type:"Ambigüedad",location:"RF-007 / RF-012 / Fuente 1 – restricción 19",original:'Fuente 1: “inserta HTML confiable” después de sanitización.',description:"No se define el identificador exacto del mecanismo en el documento oficial.",impactB:"Por confirmar.",impactT:"Requiere confirmar el comportamiento técnico sin afectar el resultado funcional principal, según la salida.",risk:"Implementación técnica o mecanismo de renderizado no trazable con precisión.",question:"¿Qué mecanismo específico corresponde a “insertar HTML confiable” después de la sanitización?",severity:"Baja"},
  {id:"HQ-007",type:"Omisión",location:"RF-005 / RF-006",original:"Por confirmar",description:"No se listan todos los controles compatibles con propiedades de ícono ni todas las traducciones requeridas.",impactB:"Por confirmar.",impactT:"Dificulta la cobertura completa de integración visual e i18n.",risk:"Algunos controles o idiomas podrían quedar fuera del alcance probado.",question:"¿Qué controles admiten custom icon además de botón, acción, navegación y encabezado? ¿Cuál es la lista completa de traducciones?",severity:"Media"},
  {id:"HQ-008",type:"Omisión",location:"RF-002",original:"Por confirmar",description:"No se especifica el comportamiento ante ZIP con archivos SVG y no SVG mezclados ni ante directorios internos.",impactB:"Por confirmar.",impactT:"Impide definir validaciones de archivo completo.",risk:"Resultado de cargas mixtas o con estructura de directorios no determinable.",question:"¿Debe ignorarse cada archivo no SVG o debe existir una combinación específica? ¿Cómo se tratan directorios, archivos vacíos y SVG duplicados?",severity:"Media"},
  {id:"HQ-009",type:"Omisión",location:"RF-008 / RF-009",original:"Por confirmar",description:"No se especifica el resultado si una operación individual de eliminación falla parcialmente.",impactB:"Por confirmar.",impactT:"Limita la cobertura de errores de persistencia.",risk:"Estado inconsistente entre archivo, manifest e índice sin criterio esperado.",question:"¿Qué ocurre si el almacenamiento elimina el archivo pero falla la actualización del manifest o índice?",severity:"Media"},
  {id:"HQ-010",type:"Inconsistencia menor",location:"RF-010 / RN-016",original:'Fuente 1: “símbolo estándar new-empty-icon”; Fuente 2: “empty-icon.svg, registrado como new-empty-icon”.',description:"La relación entre el asset y el símbolo queda implícita; ambos apuntan al mismo fallback.",impactB:"Por confirmar.",impactT:"Requiere confirmar si se presentan como uno o ambos en todas las plataformas.",risk:"Diferencias visuales o de implementación entre plataformas.",question:"¿El fallback debe ser el símbolo `new-empty-icon`, el asset `empty-icon.svg` o ambos en todas las plataformas?",severity:"Baja"},
  {id:"HQ-011",type:"Omisión",location:"RF-015",original:"Por confirmar",description:"No se documentan políticas de autorización adicionales más allá de requerir OAuth.",impactB:"Por confirmar.",impactT:"Impide probar permisos por perfil o entorno.",risk:"Usuarios no autorizados podrían no tener criterios verificables por operación o librería.",question:"¿Se requiere autorización por librería además de autenticación? ¿Qué ocurre ante usuario sin permisos?",severity:"Media"},
  {id:"HQ-012",type:"Omisión",location:"RF-013",original:"Por confirmar",description:"No se indica si los valores límite de librerías e íconos son inclusivos o exclusivos.",impactB:"Por confirmar.",impactT:"Los límites pueden interpretarse como inclusivos o exclusivos.",risk:"Comportamiento en el límite exacto no determinable.",question:"¿Los límites de 20, 200, 100 KB y 5 MB son inclusivos?",severity:"Baja"},
  {id:"HQ-013",type:"Omisión",location:"RF-004 / RF-014",original:"Por confirmar",description:"No se documentan estados exactos de NgRx ni códigos de carga/error.",impactB:"Por confirmar.",impactT:"Impide verificar todos los estados internos y de UI.",risk:"Estados de UI y recuperación no tienen criterios observables completos.",question:"¿Cuáles son los estados de carga, éxito y error y sus códigos internos?",severity:"Media"},
  {id:"HQ-014",type:"Omisión",location:"RF-011",original:"Por confirmar",description:"No se especifica el comportamiento si el import recibe metadata sin SVG requeridos o SVG sin metadata.",impactB:"Por confirmar.",impactT:"Impide probar errores de paquete y referencias huérfanas.",risk:"Importaciones incompletas podrían generar referencias inconsistentes.",question:"¿Qué ocurre si hay referencias sin SVG, SVG sin metadata o metadata inválida durante la importación?",severity:"Media"},
  {id:"HQ-015",type:"Omisión",location:"RF-001 / RF-017",original:"Por confirmar",description:"No se define cómo se comportan nombres Unicode ni caracteres especiales más allá de mayúsculas y espacios periféricos.",impactB:"Por confirmar.",impactT:"Limita pruebas de unicidad de nombres.",risk:"Regla de duplicados no determinable para nombres Unicode o especiales.",question:"¿Cómo se normalizan nombres Unicode y cómo se manejan caracteres especiales?",severity:"Media"},
];

const testability = [
["RF-001","Alta","Alto","Confirmar restricciones exactas de longitud y caracteres del nombre."],
["RF-002","Alta","Alto","Confirmar archivos ZIP con subdirectorios y comportamiento de archivos no SVG."],
["RF-003","Alta","Alto","Confirmar respuesta de nombre duplicado y longitud máxima del nombre."],
["RF-004","Media","Medio","Confirmar estados de caché, errores HTTP y tiempos de disponibilidad."],
["RF-005","Alta","Alto","Confirmar notación exacta de la referencia y controles compatibles completos."],
["RF-006","Alta","Medio","Confirmar lista exacta de sinónimos y mensajes traducidos."],
["RF-007","Alta","Alto","Confirmar tiempos de resolución y caché ante red caída."],
["RF-008","Alta","Alto","Confirmar selección múltiple y comportamiento si ocurre error parcial."],
["RF-009","Alta","Alto","Confirmar protección adicional de librería Genome y confirmaciones de UI."],
["RF-010","Alta","Alto","Confirmar exactitud visual de fallback y texto de warning en todos los idiomas."],
["RF-011","Media","Alto","Confirmar esquema completo de metadata y estrategias ante referencias faltantes."],
["RF-012","Alta","Alto","Confirmar whitelist completa de elementos y atributos."],
["RF-013","Alta","Alto","Confirmar límites inclusivos y respuestas ante librerías creadas por importación."],
["RF-014","Media","Alto","Confirmar TTL y detalles de invalidación/caché backend."],
["RF-015","Media","Alto","Confirmar proveedor OAuth, errores de autenticación y autorización por operación."],
["RF-016","Media","Alto","Confirmar si el valor por defecto se aplica por ambiente y cómo se comunica la capacidad deshabilitada."],
["RF-017","Alta","Alto","Confirmar longitud máxima de nombres y manejo exacto de caracteres Unicode."],
];

function addText(parent, text, bold=false, color="000000") {
  parent.addChildElement(new Paragraph({children:[new TextRun({text, bold, color})]}));
}

function heading(doc, text, level=HeadingLevel.Heading1) {
  body.push(new Paragraph({heading:level, children:[new TextRun({text,bold:true})]}));
}

function table(doc, headers, rows, widths) {
  const border = {style:BorderStyle.SINGLE,size:1,color:"B7B7B7"};
  const tbl = new Table({
    width:{size:100,type:WidthType.PERCENTAGE},
    rows:[
      new TableRow({children:headers.map((h,i)=>new TableCell({width:{size:widths[i],type:WidthType.PERCENTAGE},borders:{top:border,bottom:border,left:border,right:border},children:[new Paragraph({children:[new TextRun({text:h,bold:true,color:"FFFFFF"})]})], shading:{fill:"2F5597"}}))}),
      ...rows.map(r=>new TableRow({children:r.map((v,i)=>new TableCell({width:{size:widths[i],type:WidthType.PERCENTAGE},borders:{top:border,bottom:border,left:border,right:border},children:[new Paragraph({children:[new TextRun({text:String(v ?? "Por confirmar")})]})]}))}))
    ]
  });
  body.push(tbl);
  body.push(new Paragraph({text:""}));
}

const body = [];
const doc = new Document({
  creator:"QA Documental",
  title:"Análisis de Ambigüedades y Riesgos Documentales",
  description:"Informe ejecutivo de ambigüedades y riesgos basado exclusivamente en la salida de analisisdedocumentos.",
  sections:[{
    properties:{},
    headers:{default:new Header({children:[new Paragraph({alignment:AlignmentType.RIGHT,children:[new TextRun({text:"Análisis de Ambigüedades y Riesgos Documentales",color:"666666",size:18})]})]})},
    footers:{default:new Footer({children:[new Paragraph({alignment:AlignmentType.CENTER,children:[new TextRun({text:"Página "}),new TextRun({children:[PageNumber.CURRENT]})]})]})},
    children:body
  }]
});

body.push(new Paragraph({alignment:AlignmentType.CENTER,spacing:{after:300},children:[new TextRun({text:"Análisis de Ambigüedades y Riesgos Documentales",bold:true,size:36,color:"1F4E78"})]}));
body.push(new Paragraph({alignment:AlignmentType.CENTER,spacing:{after:600},children:[new TextRun({text:"Documento ejecutivo para refinamiento funcional y preparación de pruebas",italic:true,color:"666666"})]}));

body.push(new Paragraph({heading:HeadingLevel.Heading1,children:[new TextRun({text:"1. Resumen Ejecutivo",bold:true})]}));
table(doc,
 ["Dato","Resultado"],
 [
 ["Nombre del documento analizado","Íconos Personalizados (Custom Icons) en Bizagi Apps"],
 ["Documentos fuente indicados","1-FUENTE_DE_LA_VERDAD_iconos_Personalizados_en_Bizagi_Sites.docx; 2-Gesti_n_de_conos_SVG_Personalizados.docx"],
 ["Objetivo funcional","Definir la gestión integral de librerías e íconos SVG personalizados, su almacenamiento, resolución, búsqueda, exportación/importación y restricciones operativas."],
 ["Nivel general de calidad documental","No existe una contradicción que impida determinar el comportamiento esperado de un RF; se identifican 15 hallazgos abiertos de calidad."],
 ["Nivel general de testabilidad","Mixta: varios RF tienen testabilidad alta o media, pero existen omisiones que impiden cerrar criterios, límites y estados exactos."],
 ["Total de hallazgos","15"],
 ["Severidad Media","12"],
 ["Severidad Baja","3"],
 ["Severidad bloqueante","0; no se indicó ninguna"],
 ["Criterio de detención","No se activó: no existe documento vacío, ningún RF carece totalmente de comportamiento y no existe una contradicción que impida determinar al menos un RF."]
 ],[35,65]);

body.push(new Paragraph({heading:HeadingLevel.Heading1,children:[new TextRun({text:"2. Hallazgos",bold:true})]}));

for (const f of findings) {
  body.push(new Paragraph({heading:HeadingLevel.Heading2,children:[new TextRun({text:`${f.id} — ${f.type}`,bold:true})]}));
  table(doc,["Campo","Detalle"],[
    ["ID",f.id],
    ["Tipo de defecto ISTQB",f.type],
    ["Ubicación",f.location],
    ["Texto original",f.original],
    ["Descripción del problema",f.description],
    ["Impacto en negocio",f.impactB],
    ["Impacto en pruebas",f.impactT],
    ["Riesgo asociado",f.risk],
    ["Pregunta para aclaración",f.question],
    ["Severidad",f.severity],
  ],[28,72]);
}

body.push(new Paragraph({heading:HeadingLevel.Heading1,children:[new TextRun({text:"3. Problemas de Testabilidad",bold:true})]}));
table(doc,
 ["RF","Problema detectado","Información faltante","Impacto","Acción requerida"],
 testability.map(r=>[r[0],`Testabilidad: ${r[1]} | Riesgo: ${r[2]}`,r[3],"Por confirmar hasta recibir la aclaración correspondiente.","Solicitar la decisión o dato faltante y actualizar la especificación."]),
 [10,24,36,15,15]
);

body.push(new Paragraph({heading:HeadingLevel.Heading1,children:[new TextRun({text:"4. Contradicciones Detectadas",bold:true})]}));
table(doc,["ID","Fragmento A","Fragmento B","Motivo del conflicto","Riesgo generado"],[
["HQ-001",'`custom::{libraryId}_{iconId}`',"`custom::libraryId_iconId`","Ambigüedad formal sobre si las llaves literales forman parte de la referencia.","Formato exacto, persistencia y remapeo no determinables."],
["HQ-010","Símbolo estándar `new-empty-icon`.","`empty-icon.svg`, registrado como `new-empty-icon`.","La relación entre símbolo y asset queda implícita.","Posibles diferencias visuales o técnicas en fallback."]
],[10,24,24,24,18]);

body.push(new Paragraph({heading:HeadingLevel.Heading1,children:[new TextRun({text:"5. Omisiones Detectadas",bold:true})]}));
table(doc,["Categoría","Omisiones respaldadas"],[
["Reglas de negocio faltantes","La notación exacta de referencia; normalización Unicode; políticas de caché; límites inclusivos/exclusivos."],
["Validaciones faltantes","Whitelist completa de SVG; esquema de metadata; respuestas exactas por error; límites exactos; validación de paquetes incompletos."],
["Roles faltantes","Políticas de autorización por perfil o librería; autorizaciones OAuth adicionales; Por confirmar."],
["Estados faltantes","Estados exactos de carga/éxito/error de NgRx; estado visual deshabilitado por feature flag; estados por eliminación parcial."],
["Excepciones faltantes","ZIP mixto o con directorios; errores parciales de eliminación; importación incompleta; SVG no obtenible."],
["Límites no definidos","Longitud y caracteres de nombres; TTL y tamaño de caché; timeout de resolución; inclusividad de límites."]
],[28,72]);

body.push(new Paragraph({heading:HeadingLevel.Heading1,children:[new TextRun({text:"6. Términos Sin Definir",bold:true})]}));
table(doc,["Término","Ubicación","Impacto","Acción recomendada"],[
["`custom::{libraryId}_{iconId}` / `custom::libraryId_iconId`","RF-005; RN-002; Diccionario de datos","Las pruebas no pueden fijar el formato exacto.","Confirmar si las llaves son literales y documentar la notación única."],
["`new-empty-icon`","RF-010; RN-016","La relación exacta con el fallback visual no está definida.","Confirmar símbolo, asset y comportamiento por plataforma."],
["`empty-icon.svg`","RF-010; RN-016","No se define si se utiliza como asset exclusivo o junto con el símbolo.","Confirmar el contrato visual de fallback."],
["`icons-metadata.json`","RF-011; Diccionario de datos","No se puede validar el esquema ni las relaciones exportadas.","Documentar el esquema completo."],
["`manifest.json`","RF-001; RF-003; RF-008; RF-014","No se documenta su esquema completo.","Documentar estructura y reglas de actualización."],
["`libraries-index.json`","RF-004; RF-014","No se documenta su esquema completo.","Documentar estructura y reglas de caché/persistencia."],
["Estado de carga de librería","RF-004; Diccionario de datos","Los estados internos observables no están definidos.","Confirmar valores, códigos y estados de UI."],
["Whitelist de SVG","RF-012","La lista exacta de elementos y atributos permitidos no está definida.","Publicar la whitelist completa."]
],[26,24,25,25]);

body.push(new Paragraph({heading:HeadingLevel.Heading1,children:[new TextRun({text:"7. Riesgos para QA",bold:true})]}));
table(doc,["Clasificación","Riesgo identificado","Pruebas bloqueadas","Resultados esperados no determinables","Criterios de aceptación ambiguos"],[
["Diseño de pruebas","Formatos, nombres, ZIP, límites, metadata y estados no definidos.","RF-001, RF-002, RF-003, RF-005, RF-011, RF-013, RF-017.","Respuesta exacta ante duplicados, límites y paquetes incompletos.","Notación de referencia, longitud/caracteres, inclusividad de límites y Unicode."],
["Ejecución","Errores de autenticación, almacenamiento, caché y eliminación parcial.","RF-004, RF-008, RF-009, RF-014, RF-015.","Mensajes, estados y estado final tras fallos parciales.","Respuestas HTTP/OAuth, TTL, invalidación y recuperación."],
["Trazabilidad","Esquemas JSON y controles compatibles no completos.","Validación de persistencia/exportación e integración visual.","Metadatos, índices y remapeo exactos.","Cobertura de propiedades compatibles y campos de metadata."],
["Aceptación","Fallback, traducciones, feature flag y privacidad visual no cerrados.","RF-006, RF-007, RF-010, RF-012, RF-016.","Texto, fallback por plataforma y estado deshabilitado.","Criterios visuales/i18n y comportamiento técnico exacto."]
],[16,22,20,22,20]);

body.push(new Paragraph({heading:HeadingLevel.Heading1,children:[new TextRun({text:"8. Plan de Corrección Recomendado",bold:true})]}));
table(doc,["Problema","Beneficio esperado","Área responsable","Prioridad"],[
["Definir la notación exacta de la referencia custom.","Evitar interpretación distinta en persistencia y remapeo.","Por confirmar.","Por confirmar; severidad HQ-001: Media."],
["Definir longitud, caracteres y normalización Unicode de nombres.","Completar reglas de unicidad y límites de entrada.","Por confirmar.","Por confirmar; severidad HQ-002/HQ-015: Media."],
["Documentar esquemas de JSON de persistencia y exportación.","Hacer verificable la integridad de datos.","Por confirmar.","Por confirmar; severidad HQ-003: Media."],
["Definir respuestas exactas ante errores HTTP/OAuth/almacenamiento.","Cerrar estados de error y mensajes.","Por confirmar.","Por confirmar; severidad HQ-004: Media."],
["Definir TTL y políticas de caché frontend/backend.","Cerrar coherencia e invalidación.","Por confirmar.","Por confirmar; severidad HQ-005: Media."],
["Aclarar el mecanismo “HTML confiable” y whitelist SVG.","Cerrar el contrato técnico de seguridad/renderizado.","Por confirmar.","Por confirmar; severidad HQ-006/HQ-012 contextualmente Baja."],
["Completar controles compatibles y traducciones.","Completar cobertura visual e i18n.","Por confirmar.","Por confirmar; severidad HQ-007: Media."],
["Definir tratamiento de ZIP mixtos y directorios.","Cerrar validación de cargas masivas.","Por confirmar.","Por confirmar; severidad HQ-008: Media."],
["Definir el resultado de eliminaciones parciales.","Cerrar consistencia ante fallos.","Por confirmar.","Por confirmar; severidad HQ-009: Media."],
["Confirmar símbolo, asset y texto del fallback.","Cerrar criterios visuales y traducidos.","Por confirmar.","Por confirmar; severidad HQ-010: Baja."],
["Definir autorización por perfil/librería.","Completar criterios de seguridad.","Por confirmar.","Por confirmar; severidad HQ-011: Media."],
["Confirmar inclusividad de límites.","Cerrar pruebas de valores límite.","Por confirmar.","Por confirmar; severidad HQ-012: Baja."],
["Documentar estados exactos de NgRx.","Completar trazabilidad de estados internos y UI.","Por confirmar.","Por confirmar; severidad HQ-013: Media."],
["Definir resultados ante importaciones incompletas.","Evitar referencias huérfanas y paquetes ambiguos.","Por confirmar.","Por confirmar; severidad HQ-014: Media."]
],[32,28,18,22]);

body.push(new Paragraph({heading:HeadingLevel.Heading1,children:[new TextRun({text:"9. Preguntas para el Cliente",bold:true})]}));
table(doc,["Tema","Preguntas consolidadas"],[
["RF-001 y RF-017","¿Cuál es la longitud mínima/máxima de nombres de librería e ícono? ¿Qué caracteres están permitidos o prohibidos? ¿Cómo se normalizan nombres Unicode para detectar duplicados? ¿Qué respuesta exacta debe mostrarse ante un duplicado?"],
["RF-002","¿Debe ignorarse cualquier archivo no SVG dentro de un ZIP o debe existir una combinación específica? ¿Cómo se tratan directorios, archivos vacíos y SVG duplicados? ¿Cuál es el resultado si solo algunos SVG son válidos?"],
["RF-003","¿Cuál es la respuesta exacta si el nombre ya existe? ¿Qué ocurre si se agrega el último ícono permitido y luego falla el almacenamiento?"],
["RF-004","¿Cuáles son los estados de carga, éxito y error? ¿Qué TTL o invalidación usa el caché backend del índice y detalle?"],
["RF-005","¿Las llaves son literales o marcadores de posición? ¿Qué controles admiten custom icon además de los indicados?"],
["RF-006","¿Cuál es la lista completa de sinónimos e idiomas admitidos? ¿Cómo se presentan cero resultados y texto vacío?"],
["RF-007","¿Cuál es el timeout de resolución por red? ¿Qué warning exacto se muestra y cuándo se elimina al resolverse la referencia?"],
["RF-008 y RF-009","¿Qué ocurre ante fallo parcial al actualizar archivo, manifest o índice? ¿Qué confirmaciones visuales y textos se muestran antes y después de eliminar?"],
["RF-010","¿El fallback debe ser el símbolo, el asset o ambos en todas las plataformas? ¿Cuál es el texto traducido exacto del mensaje y warning?"],
["RF-011","¿Cuál es el esquema completo de `icons-metadata.json`? ¿Qué ocurre ante referencias sin SVG, SVG sin metadata o metadata inválida?"],
["RF-012","¿Cuál es la whitelist exacta de elementos, atributos y esquemas SVG? ¿Qué contenido se devuelve al usuario después de rechazar un SVG?"],
["RF-013","¿Los límites son inclusivos? ¿Qué ocurre si una importación supera los límites del destino?"],
["RF-014","¿Cuál es la duración del caché frontend y backend? ¿Cómo se sincroniza una modificación realizada desde otro editor o sesión?"],
["RF-015","¿Qué proveedor OAuth y scopes se requieren? ¿Se requiere autorización por librería? ¿Qué ocurre ante usuario no autenticado o sin permisos?"],
["RF-016","¿El feature flag puede variar por ambiente o aplicación? ¿Qué estado visual se muestra cuando está deshabilitado?"]
],[24,76]);

fs.mkdirSync(outputDir,{recursive:true});
Packer.toBuffer(doc).then(buffer=>{
  fs.writeFileSync(outputPath,buffer);
  if (!fs.existsSync(outputPath)) throw new Error("El archivo no pudo verificarse");
  console.log(outputPath);
  console.log(`Estado: creado; tamaño ${fs.statSync(outputPath).size} bytes`);
}).catch(err=>{console.error(err);process.exit(1);});
