'use strict';

const flows = {
  cases: {
    title: 'Crear casos de prueba',
    description: 'Prepara los insumos para obtener casos de prueba compatibles con Azure DevOps.',
  },
  analysis: {
    title: 'Analizar documentos',
    description: 'Prepara la documentación funcional para construir una Base de Pruebas trazable.',
  },
  ambiguity: {
    title: 'Revisar ambigüedades',
    description: 'Prepara los hallazgos para crear un informe ejecutivo de ambigüedades.',
  },
  azure: {
    title: 'Vincular en Azure DevOps',
    description: 'Información sobre la skill de vinculación de casos.',
  },
};

const $ = id => document.getElementById(id);
const cards = document.querySelectorAll('.flow-card');
// Orden de ejecución en cadena: cada paso depende de la salida del anterior.
const ORDER = ['analysis', 'cases', 'ambiguity', 'azure'];
const selected = new Set(['analysis']);

function chainIds() {
  return ORDER.filter(id => selected.has(id));
}

// Las dos primeras opciones analizan documentos originales (functional); basis usa una Base de Pruebas o test cases existentes.
function inputMode() {
  if (selected.has('analysis')) return 'functional';
  if (selected.size === 1 && selected.has('azure')) return 'none';
  if (selected.size === 1) return $('source').value === 'basis' ? 'basis' : 'functional';
  return 'basis';
}

// Vincular en Azure se pide si la skill está seleccionada o si el usuario marca crear los casos en Azure.
function azureRequested() {
  if (selected.has('azure')) return true;
  return chainIds().length === 1 && selected.has('cases') && inputMode() === 'basis' && $('create-azure').checked;
}

function configure() {
  const ids = chainIds();
  const single = ids.length === 1;
  const onlyAzure = single && ids[0] === 'azure';
  const mode = inputMode();
  $('builder-title').textContent = single ? flows[ids[0]].title : 'Ejecución en cadena';
  $('builder-description').textContent = single
    ? flows[ids[0]].description
    : 'Los pasos se ejecutan en orden y cada uno usa la salida del anterior.';
  $('chain-summary').hidden = single;
  $('chain-summary').textContent = ids.map((id, index) => `${index + 1}. ${flows[id].title}`).join('  →  ');
  $('source-group').hidden = !(single && (ids[0] === 'cases' || ids[0] === 'ambiguity'));
  $('create-azure-group').hidden = !(single && ids[0] === 'cases' && mode === 'basis');
  $('azure-fields').hidden = !azureRequested();
  $('cases-fields').hidden = !ids.includes('cases');
  $('azure-info').hidden = !onlyAzure;
  $('files').value = '';
  $('file-list').replaceChildren();
  $('result').hidden = true;
  $('error').hidden = true;
  updateSource();
  return mode;
}

// Un único XLSX se adjunta solo para vincular en Azure.
function isXlsxOnly() {
  const ids = chainIds();
  return ids.length === 1 && ids[0] === 'azure';
}

function updateSource() {
  const mode = inputMode();
  const allowXlsx = mode === 'basis';
  const onlyAzure = isXlsxOnly();
  $('files').accept = onlyAzure ? '.xlsx' : allowXlsx ? '.pdf,.docx,.txt,.md,.xlsx' : '.pdf,.docx,.txt';
  $('files').multiple = !onlyAzure;
  $('upload-help').textContent = onlyAzure
    ? 'XLSX de Test Cases para Azure DevOps · 1 archivo de hasta 10 MB'
    : `${allowXlsx ? 'PDF, DOCX, TXT, MD o XLSX' : 'PDF, DOCX o TXT'} · hasta 10 archivos de 10 MB cada uno`;
  $('source-help').textContent = {
    functional: 'Adjunta la fuente de la verdad y los documentos oficiales; primero se solicitará a analisisdedocumentos que construya la Base de Pruebas.',
    basis: 'Adjunta la Base de Pruebas generada por analisisdedocumentos, o un XLSX de test cases que ya existen (en ese caso no se generan casos nuevos).',
  }[mode];
  $('files').value = '';
  $('file-list').replaceChildren();
  $('result').hidden = true;
}

function syncCards() {
  cards.forEach(item => {
    const on = selected.has(item.dataset.flow);
    item.classList.toggle('selected', on);
    item.setAttribute('aria-pressed', String(on));
  });
}

cards.forEach(card => card.addEventListener('click', () => {
  const id = card.dataset.flow;
  if (selected.has(id)) {
    if (selected.size === 1) return;
    selected.delete(id);
  } else {
    selected.add(id);
  }
  syncCards();
  configure();
}));
$('source').addEventListener('change', configure);
$('create-azure').addEventListener('change', configure);
$('files').addEventListener('change', () => {
  $('result').hidden = true;
  $('file-list').replaceChildren();
  for (const file of $('files').files) {
    const item = document.createElement('li');
    const size = file.size >= 1024 * 1024 ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`;
    item.textContent = `${file.name} · ${size}`;
    $('file-list').append(item);
  }
});

const outputDirectory = 'C:\\Dev\\qa-workspace\\salida';

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

// Cada paso lleva su id (para el servidor) y su texto; los insumos comunes se anteponen al ejecutar.
function buildSteps(paths) {
  const mode = inputMode();
  const ids = chainIds();
  const plan = $('plan').value.trim();
  const story = $('story').value.trim();
  const source = ids.length === 1 && ids[0] === 'azure' ? 'el XLSX adjunto indicado arriba' : 'el XLSX de casos (el adjunto si ya existe, o el generado en esta ejecución)';
  const createInAzure = azureRequested() && ids.includes('cases');
  const areaPath = $('area-path').value.trim();
  const assignedTo = $('assigned-to').value.trim();
  const tags = $('tags').value.trim();
  const inputs = paths.length ? [
    'Usa los archivos locales siguientes como entrada (no inventes información):',
    ...paths.map(file => `- ${file}`),
    '',
  ] : [];
  if (mode === 'basis') {
    inputs.push('Los archivos adjuntos son la salida de la skill analisisdedocumentos (Base de Pruebas) o un XLSX de test cases ya creados. Si hay un XLSX de test cases ya creados, úsalo tal cual y no generes casos nuevos. En otro caso, usa la Base de Pruebas como única fuente y no vuelvas a analizar documentación funcional.', '');
  }
  // Fuente de la Base de Pruebas para los pasos siguientes: el adjunto (modo basis) o el archivo que genera el paso de análisis.
  const basisSource = mode === 'basis'
    ? `los archivos adjuntos (${paths.join(', ')}), que son la salida de analisisdedocumentos; úsalos sin releer la documentación funcional original`
    : `el archivo ${outputDirectory}\\Base_de_pruebas.md, que es la salida de analisisdedocumentos de esta ejecución`;
  const steps = [];
  if (mode === 'functional') {
    steps.push({ id: 'analysis', texto: `Ejecuta la skill analisisdedocumentos sobre la fuente de la verdad y los documentos oficiales adjuntos, respetando sus criterios de detención. Su salida es la Base de Pruebas para los pasos siguientes. Guárdala completa en ${outputDirectory}\\Base_de_pruebas.md, sobrescribiendo la anterior, y devuélvela también en tu respuesta.` });
  }
  if (ids.includes('cases')) {
    const publishing = createInAzure
      ? 'Los casos se publicarán en Azure DevOps en el paso siguiente; no los publiques tú en este paso.'
      : 'No publiques ni vincules casos en Azure DevOps.';
    steps.push({ id: 'cases', texto: `Usa el agente creadortestcases con la Base de Pruebas (${basisSource}) para generar los casos de prueba y un XLSX compatible con Azure DevOps, salvo que se haya adjuntado un XLSX de test cases ya creados. Respeta sus reglas y criterios de detención. Si solo algunos casos tienen información ambigua o resultados no definidos, continúa con los demás y marca los afectados como [PENDIENTE] y "Por confirmar", sin inventar comportamientos; informa "Estado: completado con pendientes" y enumera las aclaraciones necesarias. Valores obligatorios de la solicitud: Area Path "${areaPath}" y Assigned To "${assignedTo}"; úsalos tal cual en las columnas Area Path y Assigned To de todas las filas, sin valores fijos. Tags: ${tags ? `"${tags}", tal cual, solo esas etiquetas` : 'vacío, el usuario no indicó etiquetas'}; no agregues otras. ${publishing} Guarda el XLSX en ${outputDirectory} con nombre exacto Casos_de_prueba.xlsx, sobrescribiendo el archivo anterior si existe. No generes otros archivos de casos.` });
  }
  if (ids.includes('ambiguity')) {
    steps.push({ id: 'ambiguity', texto: `Usa el agente analizador de ambigüedades con la salida de analisisdedocumentos (${basisSource}) para generar el informe Word, respetando sus criterios de detención. No generes casos de prueba. Guarda el Word en ${outputDirectory} con nombre exacto Ambigüedades.docx, sobrescribiendo el archivo anterior si existe.` });
  }
  if (ids.includes('azure') || createInAzure) {
    steps.push({ id: 'azure', texto: `Usa la skill creaciondehistoriadeusuario para vincular casos en Azure DevOps. Test Plan: "${plan}". Historia de Usuario: "${story}". Fuente de Test Cases: ${source}. Area Path: "${areaPath}". Assigned To: "${assignedTo}" (usa estos valores para los casos creados). No publiques ni vincules casos marcados [PENDIENTE] ni casos con pasos o resultados "Por confirmar"; enuméralos como pendientes de aclaración. Si no quedan casos completos, detén solo la publicación e informa el motivo. Publica en Azure DevOps únicamente los casos completos: crea solo los Test Cases faltantes en la suite de la Historia y vincúlalos a ella según la skill. Reutiliza los existentes sin duplicarlos y verifica en Azure DevOps los casos, pasos y relaciones antes de declarar éxito. Si una validación falla, detente y reporta exactamente qué se creó o vinculó.` });
  }
  return { inputs, steps };
}

function createPrompt(paths) {
  const { inputs, steps } = buildSteps(paths);
  const lines = [...inputs];
  if (steps.length > 1) {
    lines.push('Ejecuta en este orden:', ...steps.map((step, index) => `${index + 1}. ${step.texto}`), '');
    lines.push('Si un paso se detiene por sus criterios de detención, no ejecutes los pasos que dependan de él y explica el motivo.');
  } else {
    lines.push(steps[0].texto);
  }
  lines.push('', 'Al final indica el estado de cada paso (completado, detenido u omitido) y la ubicación de los archivos generados. No afirmes que se creó un archivo sin verificarlo.');
  return lines.join('\n');
}

let preparedSteps = [];
let runSource = null;

$('prepare').addEventListener('click', async () => {
  $('error').hidden = true;
  $('result').hidden = true;
  const showError = (message, field) => {
    $('error').textContent = message;
    $('error').hidden = false;
    $('error').scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (field) field.focus();
  };
  const xlsxOnly = isXlsxOnly();
  const planValue = $('plan').value.trim();
  if (chainIds().includes('cases') && (!$('area-path').value.trim() || !$('assigned-to').value.trim())) {
    showError('Indica el Area Path y el Assigned To para crear los casos de prueba.', $('area-path').value.trim() ? $('assigned-to') : $('area-path'));
    return;
  }
  if (azureRequested() && (!isHttpUrl(planValue) || !$('story').value.trim())) {
    showError(!isHttpUrl(planValue)
      ? 'Indica la URL del Test Plan de Azure DevOps (http o https).'
      : 'Indica el nombre de la Historia de Usuario para la vinculación en Azure.', isHttpUrl(planValue) ? $('story') : $('plan'));
    return;
  }
  const files = [...$('files').files];
  const allowed = $('files').accept.split(',');
  const maxFiles = xlsxOnly ? 1 : 10;
  if (!files.length || files.length > maxFiles || files.some(file => !allowed.some(ext => file.name.toLowerCase().endsWith(ext)) || file.size === 0 || file.size > 10 * 1024 * 1024)) {
    showError(xlsxOnly
      ? 'Selecciona un único archivo XLSX, no vacío y de hasta 10 MB.'
      : 'Selecciona de 1 a 10 archivos permitidos, no vacíos y de hasta 10 MB cada uno.', $('files'));
    return;
  }
  const data = new FormData();
  files.forEach(file => data.append('files', file));
  $('prepare').disabled = true;
  $('source').disabled = true;
  $('files').disabled = true;
  $('loader').hidden = false;
  cards.forEach(card => { card.disabled = true; });
  try {
    const response = await fetch('/api/archivos', { method: 'POST', body: data });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'No se pudieron guardar los archivos.');
    const paths = result.paths;
    const { inputs, steps } = buildSteps(paths);
    preparedSteps = steps.map(step => ({
      id: step.id,
      prompt: [...inputs, step.texto, '', 'Al final indica el estado del paso y la ubicación de los archivos generados. No afirmes que se creó un archivo sin verificarlo.'].join('\n'),
    }));
    $('prompt').value = createPrompt(paths);
    $('copy-status').textContent = '';
    $('run-panel').hidden = true;
    $('result').hidden = false;
    $('result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    loadDownloads();
  } catch (error) {
    $('error').textContent = `No se pudo preparar la solicitud: ${error.message}`;
    $('error').hidden = false;
  } finally {
    $('loader').hidden = true;
    $('prepare').disabled = false;
    $('source').disabled = false;
    $('files').disabled = false;
    cards.forEach(card => { card.disabled = false; });
  }
});

function addRunLine(text, kind) {
  const item = document.createElement('li');
  item.className = kind || '';
  item.textContent = text;
  $('run-log').append(item);
  item.scrollIntoView({ block: 'nearest' });
  return item;
}

function finishRun() {
  runSource = null;
  $('run-loader').hidden = true;
  $('run').disabled = false;
  $('prepare').disabled = false;
}

function streamRun(id) {
  const source = new EventSource(`/api/ejecutar/${id}/eventos`);
  runSource = source;
  source.addEventListener('paso', event => {
    const data = JSON.parse(event.data);
    const label = `${data.indice + 1}. ${data.titulo}`;
    if (data.estado === 'en_curso') {
      $('run-status').textContent = `Paso ${data.indice + 1} de ${preparedSteps.length}: ${data.titulo}…`;
      addRunLine(`${label}: en curso`);
      return;
    }
    const blocked = data.estado === 'bloqueado';
    const item = addRunLine(`${label}: ${blocked ? 'bloqueado' : 'completado'}${data.segundos === undefined ? '' : ` en ${data.segundos} s`}`, blocked ? 'error' : 'ok');
    if (data.resumen) {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'Ver resumen';
      const text = document.createElement('p');
      text.textContent = data.resumen;
      details.append(summary, text);
      item.append(details);
    }
  });
  source.addEventListener('herramienta', event => {
    const data = JSON.parse(event.data);
    $('run-status').textContent = `Usando ${data.nombre}…`;
  });
  source.addEventListener('fallo', event => {
    addRunLine(JSON.parse(event.data).mensaje, 'error');
  });
  source.addEventListener('fin', event => {
    const data = JSON.parse(event.data);
    runSource = null;
    source.close();
    const messages = {
      completado: ['Ejecución completada.', 'ok'],
      detenido: ['La cadena se detuvo en un paso bloqueado; los pasos siguientes no se ejecutaron.', 'error'],
    };
    const [text, kind] = messages[data.estado] || ['La ejecución terminó con errores.', 'error'];
    addRunLine(text, kind);
    finishRun();
    loadDownloads();
  });
  source.onerror = () => {
    if (runSource !== source) return;
    source.close();
    addRunLine('Se perdió la conexión con el servidor. Revisa la consola del servidor.', 'error');
    finishRun();
  };
}

$('run').addEventListener('click', async () => {
  if (!preparedSteps.length || runSource) return;
  $('run').disabled = true;
  $('prepare').disabled = true;
  $('run-panel').hidden = false;
  $('run-log').replaceChildren();
  $('run-loader').hidden = false;
  $('run-status').textContent = 'Iniciando ejecución…';
  try {
    const response = await fetch('/api/ejecutar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ steps: preparedSteps }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'No se pudo iniciar la ejecución.');
    streamRun(result.id);
  } catch (error) {
    addRunLine(`No se pudo iniciar la ejecución: ${error.message}`, 'error');
    finishRun();
  }
});

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('prompt').value);
    $('copy-status').textContent = 'Solicitud copiada.';
  } catch {
    $('prompt').focus();
    $('prompt').select();
    $('copy-status').textContent = 'No se pudo copiar automáticamente. Copia el texto seleccionado.';
  }
});

const outputGroups = [
  { title: 'CASOS DE PRUEBA', match: name => name === 'Casos_de_prueba.xlsx' },
  { title: 'AMBIGÜEDADES', match: name => name === 'Ambigüedades.docx' },
];

function formatSize(bytes) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

let downloadsRequest = 0;

async function loadDownloads() {
  const requestId = ++downloadsRequest;
  $('downloads-error').hidden = true;
  $('downloads-loader').hidden = false;
  const container = $('downloads-groups');
  try {
    const response = await fetch('/api/salida', { cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'No se pudo leer la carpeta salida.');
    if (requestId !== downloadsRequest) return;
    container.replaceChildren();
    $('downloads-empty').hidden = result.files.length > 0;
    let remaining = [...result.files];
    for (const group of outputGroups) {
      const items = remaining.filter(file => group.match(file.name));
      if (!items.length) continue;
      remaining = remaining.filter(file => !items.includes(file));
      const box = document.createElement('div');
      box.className = 'download-group';
      const heading = document.createElement('h3');
      heading.textContent = group.title;
      box.append(heading);
      for (const file of items) {
        const row = document.createElement('div');
        row.className = 'download-item';
        const info = document.createElement('div');
        info.className = 'download-info';
        const name = document.createElement('strong');
        name.textContent = file.name;
        const meta = document.createElement('small');
        meta.textContent = `${formatSize(file.size)} · ${new Date(file.modified).toLocaleString('es')}`;
        info.append(name, meta);
        const link = document.createElement('a');
        link.className = 'download-link';
        link.href = `/api/salida/${encodeURIComponent(file.name)}`;
        link.textContent = 'Descargar ↓';
        row.append(info, link);
        box.append(row);
      }
      container.append(box);
    }
  } catch (error) {
    if (requestId !== downloadsRequest) return;
    $('downloads-error').textContent = `No se pudieron cargar las descargas: ${error.message}`;
    $('downloads-error').hidden = false;
  } finally {
    if (requestId === downloadsRequest) $('downloads-loader').hidden = true;
  }
}

$('refresh-downloads').addEventListener('click', loadDownloads);
window.addEventListener('focus', loadDownloads);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') loadDownloads();
});
loadDownloads();

configure();
