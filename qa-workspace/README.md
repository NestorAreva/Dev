# QA Workspace

Página local para explorar dos skills y dos agentes de QA, adjuntar documentos y preparar una solicitud para Copilot en VS Code. No ejecuta los agentes ni genera archivos por sí misma.

## Iniciar

Requiere Node.js 22 o superior. En PowerShell:

```powershell
Set-Location C:\Dev\qa-workspace
node server.js
```

Abre `http://127.0.0.1:3000`. Mantén la terminal abierta mientras uses la página. Para detenerla, pulsa `Ctrl+C`. Si el puerto está ocupado, usa `$env:PORT=3001; node server.js` y abre la dirección indicada en la consola.

## Uso

1. Selecciona uno o varios flujos. Con uno solo, se prepara esa solicitud. Con varios (o los cuatro), se prepara una ejecución en cadena en este orden: `analisisdedocumentos` → `creadortestcases` → `analizador de ambigüedades` → `creaciondehistoriadeusuario`. Cada paso usa la salida del anterior y, si un paso se detiene, los que dependen de él se omiten. Con la vinculación en Azure seleccionada en cadena, indica el Test Plan y el nombre de la Historia de Usuario. La vinculación se prepara sin publicar. Si seleccionas solo la tarjeta de Azure, se muestra información sin preparar solicitud.
2. Para casos o ambigüedades, indica si adjuntas documentación funcional o la salida existente de `analisisdedocumentos`. Los agentes necesitan esta salida y no analizan documentos funcionales directamente.
3. Selecciona entre 1 y 10 archivos, de hasta 10 MB cada uno. Los documentos funcionales pueden ser PDF, DOCX o TXT; una salida previa también puede ser Markdown.
4. Prepara y copia la solicitud. Abre `C:\Dev` en VS Code y pégala en el chat de Copilot, que debe tener acceso a los archivos y a las definiciones locales de las skills y los agentes. Copilot realizará el trabajo según sus herramientas y permisos disponibles.

La opción de casos solicita un XLSX compatible con Azure DevOps; no publica ni vincula casos en Azure. Las capacidades y criterios de detención están definidos por las skills y los agentes, no por esta página.

Si una ambigüedad solo afecta a algunos casos, se generan también los demás. Los casos afectados se identifican con `[PENDIENTE]` y los datos o resultados no definidos con `Por confirmar`; deben aclararse antes de ejecutarlos o publicarlos. La ejecución sigue deteniéndose si no hay RF o condiciones de prueba válidas, o faltan los datos obligatorios para generar casos.

## Archivos y privacidad

Los documentos se copian a `C:\Dev\qa-workspace\solicitudes`, en una carpeta única por solicitud. Permanecen allí hasta que los elimines manualmente. Cualquier persona con acceso a esos archivos locales podrá leerlos; no subas información que no puedas guardar allí. La página no envía archivos a Azure ni solicita credenciales. Al pegar la solicitud en Copilot, este puede procesar los archivos mediante sus propios servicios y políticas de privacidad.

El servidor escucha solo en `127.0.0.1` y acepta cargas únicamente desde su propio origen. No está diseñado para exponerse a la red o a internet.
