'use strict';

const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ExcelJS = require('exceljs');

const root = path.join(__dirname, '..');

function loadApp() {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, {
      value: '', checked: false, files: [], addEventListener() {}, replaceChildren() {},
    });
    return elements.get(id);
  };
  const context = vm.createContext({
    document: { getElementById: element, querySelectorAll: () => [], addEventListener() {} },
    window: { addEventListener() {} },
    fetch: async () => ({ ok: true, json: async () => ({ files: [] }) }),
    URL,
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'app.js'), 'utf8'), context);
  return { context, element };
}

test('solicita casos pendientes y excluye esos casos de la publicación', () => {
  const { context, element } = loadApp();
  element('source').value = 'basis';
  element('area-path').value = 'Proyecto';
  element('assigned-to').value = 'Equipo';
  vm.runInContext("selected.clear(); selected.add('cases'); selected.add('azure')", context);
  const steps = vm.runInContext("buildSteps(['C:\\\\entrada.md']).steps", context);
  const cases = steps.find(step => step.id === 'cases').texto;
  const azure = steps.find(step => step.id === 'azure').texto;
  assert.match(cases, /continúa con los demás/);
  assert.match(cases, /\[PENDIENTE\].*Por confirmar/);
  assert.match(cases, /Estado: completado con pendientes/);
  assert.match(azure, /No publiques ni vincules casos marcados \[PENDIENTE\]/);
  assert.match(azure, /Si no quedan casos completos/);
});

async function workbook(rows, directory) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Casos');
  sheet.addRow(['ID', 'Work Item Type', 'Title', 'Test Step', 'Step Action', 'Step Expected', 'Area Path', 'Assigned To', 'State', 'Tags']);
  rows.forEach(row => sheet.addRow(row));
  const file = path.join(directory, 'casos.xlsx');
  await book.xlsx.writeFile(file, { useSharedStrings: true });
  return file;
}

test('el filtro conserva los casos completos y excluye los pendientes', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-pendientes-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = await workbook([
    ['TC-001', 'Test Case', '[Módulo] Caso completo', 1, 'Abrir', 'Visible', 'A', 'B', 'Design'],
    ['TC-002', 'Test Case', '[Módulo] [PENDIENTE] Cookie', 1, 'Alterar cookie', 'Por confirmar', 'A', 'B', 'Design'],
    ['TC-003', 'Test Case', '[Módulo] Otro caso', 1, 'Por confirmar', 'Visible', 'A', 'B', 'Design'],
  ], directory);
  const script = fs.readFileSync(path.join(root, 'subir-casos.ps1'), 'utf8').split('# --- 2.')[0];
  const command = `$XlsxPath = '${file.replace(/'/g, "''")}';\n${script.replace(/param\([\s\S]*?\n\)/, '')}\n$cases | ConvertTo-Json -Compress`;
  const output = execFileSync('powershell.exe', ['-NoProfile', '-EncodedCommand', Buffer.from(command, 'utf16le').toString('base64')], { encoding: 'utf8' });
  assert.match(output, /TC-002, TC-003/);
  assert.equal(JSON.parse(output.trim().split(/\r?\n/).pop()).OriginId, 'TC-001');
});

test('si todos los casos están pendientes no intenta publicar', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-pendientes-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = await workbook([
    ['TC-001', 'Test Case', '[Módulo] [PENDIENTE] Cookie', 1, 'Alterar cookie', 'Por confirmar', 'A', 'B', 'Design'],
  ], directory);
  const result = spawnSync('powershell.exe', ['-NoProfile', '-File', path.join(root, 'subir-casos.ps1'), '-XlsxPath', file, '-Apply'], { encoding: 'utf8' });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /TC-001/);
  assert.match(result.stdout, /No hay casos completos para publicar/);
});
