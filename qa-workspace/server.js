'use strict';

const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { CopilotClient, approveAll } = require('@github/copilot-sdk');

const root = __dirname;
const workspaceRoot = path.resolve(root, '..');
const skillDirectories = [path.join(workspaceRoot, '.agents', 'skills')];
const agentFiles = {
  creadortestcases: path.join(workspaceRoot, '.github', 'agents', 'creadortestcases.agent.md'),
  'analizador de ambigüedades': path.join(workspaceRoot, '.github', 'agents', 'analizador de ambigüedades.agent.md'),
};
const stepAgents = { cases: 'creadortestcases', ambiguity: 'analizador de ambigüedades' };
const stepTitles = {
  analysis: 'Analizar documentos',
  cases: 'Crear casos de prueba',
  ambiguity: 'Revisar ambigüedades',
  azure: 'Vincular en Azure DevOps',
};
const maxStepPrompt = 30000;
const maxRunBody = 1024 * 1024;
const maxPreviousOutput = 20000;
// Detecta cuando el agente declara que un paso no pudo completarse (la cadena se detiene).
const blockedPattern = /estado[^\n]{0,40}\b(bloqueado|detenido)\b/i;
const stepTimeout = 60 * 60 * 1000;
const jobs = new Map();
let activeJob = null;
const port = Number(process.env.PORT || 3000);
const maxFileSize = 10 * 1024 * 1024;
const maxRequestSize = 101 * 1024 * 1024;
const allowedTypes = new Set(['.pdf', '.docx', '.txt', '.md', '.xlsx']);
const outputDirectory = path.join(root, 'salida');
const outputFileNames = new Set(['Casos_de_prueba.xlsx', 'Ambigüedades.docx']);
const outputTypes = {
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
const staticFiles = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
};

function respond(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosiff' });
  res.end(JSON.stringify(data));
}

async function receiveFiles(req, res) {
  if (req.headers.origin !== `http://127.0.0.1:${port}`) {
    return respond(res, 403, { error: 'Origen no permitido. Abre la página desde la dirección indicada por el servidor.' });
  }
  if (!req.headers['content-type']?.startsWith('multipart/form-data;')) {
    return respond(res, 400, { error: 'La solicitud debe contener archivos.' });
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxRequestSize) {
      return respond(res, 413, { error: 'Los archivos superan el límite total permitido.' });
    }
    chunks.push(chunk);
  }
  let form;
  try {
    const request = new Request(`http://127.0.0.1:${port}/api/archivos`, {
      method: 'POST',
      headers: { 'content-type': req.headers['content-type'] },
      body: Buffer.concat(chunks),
    });
    form = await request.formData();
  } catch {
    return respond(res, 400, { error: 'No se pudieron leer los archivos enviados.' });
  }
  const files = form.getAll('files');
  if (files.length < 1 || files.length > 10 || files.some(file => typeof file === 'string')) {
    return respond(res, 400, { error: 'Selecciona entre 1 y 10 archivos.' });
  }
  for (const file of files) {
    if (!allowedTypes.has(path.extname(file.name).toLowerCase()) || file.size === 0 || file.size > maxFileSize) {
      return respond(res, 400, { error: `Archivo no válido: ${file.name}. Usa PDF, DOCX, TXT, MD o XLSX de hasta 10 MB y que no estén vacíos.` });
    }
  }
  const directory = path.join(root, 'solicitudes', randomUUID());
  await fs.mkdir(directory, { recursive: true });
  const paths = [];
  for (const [index, file] of files.entries()) {
    const ext = path.extname(file.name).toLowerCase();
    const base = path.basename(file.name, path.extname(file.name)).replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 80) || 'documento';
    const target = path.join(directory, `${index + 1}-${base}${ext}`);
    await fs.writeFile(target, Buffer.from(await file.arrayBuffer()), { flag: 'wx' });
    paths.push(target);
  }
  respond(res, 200, { paths });
}

async function listOutputs() {
  const entries = await fs.readdir(outputDirectory, { withFileTypes: true }).catch(() => []);
  const files = [];
  for (const entry of entries) {
    const ext = path.extname(entry.name).toLowerCase();
    if (!entry.isFile() || !outputFileNames.has(entry.name) || !outputTypes[ext]) continue;
    const stats = await fs.stat(path.join(outputDirectory, entry.name));
    files.push({ name: entry.name, size: stats.size, modified: stats.mtime.toISOString() });
  }
  return files.sort((a, b) => b.modified.localeCompare(a.modified));
}

async function serveOutput(req, res) {
  const name = decodeURIComponent(req.url.slice('/api/salida/'.length));
  const files = await listOutputs();
  const file = files.find(item => item.name === name);
  if (!file || name !== path.basename(name)) {
    return respond(res, 404, { error: 'Archivo no encontrado en salida.' });
  }
  const content = await fs.readFile(path.join(outputDirectory, file.name));
  res.writeHead(200, {
    'Content-Type': outputTypes[path.extname(file.name).toLowerCase()],
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    'Content-Length': content.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(content);
}

async function readBody(req, limit) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('La solicitud supera el tamaño permitido.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function loadCustomAgents() {
  return Promise.all(Object.entries(agentFiles).map(async ([name, file]) => {
    const text = await fs.readFile(file, 'utf8');
    const prompt = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim();
    return { name, displayName: name, description: `Agente ${name}`, prompt };
  }));
}

function writeEvent(res, event) {
  res.write(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`);
}

function publish(job, type, data) {
  const event = { type, data };
  job.events.push(event);
  for (const res of job.clients) writeEvent(res, event);
}

async function runJob(job) {
  const client = new CopilotClient();
  const outputs = [];
  let stopped = false;
  try {
    const customAgents = await loadCustomAgents();
    await client.start();
    for (const [index, step] of job.steps.entries()) {
      publish(job, 'paso', { indice: index, id: step.id, titulo: stepTitles[step.id], estado: 'en_curso' });
      const startedAt = Date.now();
      const session = await client.createSession({
        workingDirectory: workspaceRoot,
        onPermissionRequest: approveAll,
        skillDirectories,
        customAgents,
        agent: stepAgents[step.id],
        ...(process.env.QA_MODEL ? { model: process.env.QA_MODEL } : {}),
        ...(process.env.QA_REASONING_EFFORT ? { reasoningEffort: process.env.QA_REASONING_EFFORT } : {}),
      });
      try {
        session.on('tool.execution_start', event => publish(job, 'herramienta', { indice: index, nombre: event.data.toolName }));
        const prompt = outputs.length
          ? `${step.prompt}\n\nSalidas de los pasos anteriores (úsalas como entrada):\n${outputs.map(item => `--- ${item.titulo} ---\n${item.texto}`).join('\n\n')}`
          : step.prompt;
        const message = await session.sendAndWait({ prompt }, stepTimeout);
        const texto = (message?.data.content ?? '').slice(0, maxPreviousOutput);
        const segundos = Math.round((Date.now() - startedAt) / 1000);
        const blocked = blockedPattern.test(texto);
        outputs.push({ titulo: stepTitles[step.id], texto });
        publish(job, 'paso', { indice: index, id: step.id, titulo: stepTitles[step.id], estado: blocked ? 'bloqueado' : 'completado', segundos, resumen: texto.slice(0, 1500) });
        if (blocked) {
          stopped = true;
          break;
        }
      } finally {
        await session.disconnect().catch(() => {});
      }
    }
    publish(job, 'fin', { estado: stopped ? 'detenido' : 'completado' });
  } catch (error) {
    console.error('Error al ejecutar el flujo:', error);
    publish(job, 'fallo', { mensaje: error.message });
    publish(job, 'fin', { estado: 'error' });
  } finally {
    await client.stop().catch(() => {});
    job.done = true;
    for (const res of job.clients) res.end();
    job.clients.clear();
    if (activeJob === job) activeJob = null;
  }
}

async function startRun(req, res) {
  if (req.headers.origin !== `http://127.0.0.1:${port}`) {
    return respond(res, 403, { error: 'Origen no permitido. Abre la página desde la dirección indicada por el servidor.' });
  }
  if (activeJob) {
    return respond(res, 409, { error: 'Ya hay una ejecución en curso. Espera a que termine.' });
  }
  let body;
  try {
    body = JSON.parse(await readBody(req, maxRunBody));
  } catch {
    return respond(res, 400, { error: 'La solicitud de ejecución no es válida.' });
  }
  const steps = Array.isArray(body.steps) ? body.steps : [];
  const valid = steps.length >= 1 && steps.length <= 4 && steps.every(step =>
    stepTitles[step?.id] && typeof step.prompt === 'string' && step.prompt.trim() && step.prompt.length <= maxStepPrompt);
  if (!valid) {
    return respond(res, 400, { error: 'Selecciona al menos un flujo válido.' });
  }
  const job = { id: randomUUID(), steps: steps.map(step => ({ id: step.id, prompt: step.prompt })), events: [], clients: new Set(), done: false };
  jobs.set(job.id, job);
  activeJob = job;
  for (const old of [...jobs.values()].filter(item => item.done).slice(0, -10)) jobs.delete(old.id);
  respond(res, 202, { id: job.id });
  runJob(job);
}

function streamJob(req, res, id) {
  const job = jobs.get(id);
  if (!job) {
    return respond(res, 404, { error: 'Ejecución no encontrada.' });
  }
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Content-Type-Options': 'nosniff' });
  for (const event of job.events) writeEvent(res, event);
  if (job.done) return res.end();
  job.clients.add(res);
  req.on('close', () => job.clients.delete(res));
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'POST' && req.url === '/api/archivos') {
      await receiveFiles(req, res);
      return;
    }
    if (req.method === 'POST' && req.url === '/api/ejecutar') {
      await startRun(req, res);
      return;
    }
    const runEvents = /^\/api\/ejecutar\/([0-9a-f-]{36})\/eventos$/.exec(req.url);
    if (req.method === 'GET' && runEvents) {
      streamJob(req, res, runEvents[1]);
      return;
    }
    if (req.method === 'GET' && req.url === '/api/salida') {
      respond(res, 200, { files: await listOutputs() });
      return;
    }
    if (req.method === 'GET' && req.url.startsWith('/api/salida/')) {
      await serveOutput(req, res);
      return;
    }
    const entry = staticFiles[req.url];
    if (req.method !== 'GET' || !entry) {
      respond(res, 404, { error: 'Recurso no encontrado.' });
      return;
    }
    const content = await fs.readFile(path.join(root, entry[0]));
    res.writeHead(200, {
      'Content-Type': entry[1],
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    });
    res.end(content);
  } catch (error) {
    console.error('Error al procesar la solicitud:', error);
    if (!res.headersSent) respond(res, 500, { error: 'No se pudo completar la solicitud. Revisa la consola del servidor; pueden existir archivos parcialmente guardados.' });
    else res.destroy();
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`QA Workspace disponible en http://127.0.0.1:${port}`);
});
