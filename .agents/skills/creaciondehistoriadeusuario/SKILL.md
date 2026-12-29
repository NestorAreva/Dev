---
name: creaciondehistoriadeusuario
description: Vincula casos de prueba existentes a una Historia de Usuario y su Test Plan en Azure DevOps, creando solo los Test Cases faltantes y reutilizando los existentes.
argument-hint: Test Plan de Azure DevOps (URL) y nombre de la Historia de Usuario
---

# creaciondehistoriadeusuario

Al iniciar, pedir al usuario únicamente lo siguiente (la única excepción posterior es la solicitud de precisar el nombre de la Historia prevista en HU-003):

1. El Test Plan de Azure DevOps (nombre, ID o URL).
2. El nombre de la Historia de Usuario.

No solicitar el ID de la Historia, proyecto, suite, archivo, datos de asignación ni otros datos que puedan obtenerse del Test Plan, la Historia o la fuente de Test Cases. Identificar la fuente de los Test Cases en la conversación, entre los archivos disponibles o en la salida de `creadordetestcases`. Si no hay una fuente válida, detenerse y reportarlo sin pedir otro dato.

No analizar requisitos ni inventar casos de prueba. Los casos existentes no se modifican; solo se reutilizan, crean o vinculan.

Antes de publicar, excluir e informar los casos cuyo título contenga `[PENDIENTE]` o cuya acción o resultado de algún paso contenga `Por confirmar`. Continuar con los casos completos, sin modificar la fuente. Si todos están pendientes, detener únicamente la publicación e indicar que no hay casos completos. Las demás validaciones de publicación siguen aplicando a los casos incluidos.

Archivos de entrada aceptados:

- XLSX de Test Cases para Azure DevOps.
- Markdown, Word o PDF provenientes de `creadordetestcases`, únicamente si contienen Test Cases con pasos.

Si el archivo no contiene casos de prueba válidos con pasos, detener y mostrar: "El archivo no contiene casos de prueba válidos."

## LECTURA DEL XLSX

Cuando la entrada sea XLSX:

- Validar las columnas `ID`, `Title`, `Test Step`, `Step Action`, `Step Expected`, `Area Path`, `Assigned To`, `State` y `Tags`.
- Agrupar las filas por `ID`. El título puede aparecer solo en la primera fila del caso; las filas siguientes pertenecen al mismo caso hasta que comience otro ID.
- Conservar cada `Test Step`, `Step Action` y `Step Expected` sin omitir ni reordenar pasos.
- Validar que cada caso tenga ID, título y al menos un paso con acción y resultado esperado.
- Tratar IDs como `TC-001` como identificadores de origen, no como IDs de work items de Azure DevOps. Guardar la correspondencia entre el ID de origen y el ID de Azure DevOps asignado.
- No asignar `Created Date` si Azure DevOps lo administra como campo de solo lectura.
- Validar `Area Path`, `Assigned To` y `State` en el proyecto destino. Si alguno no existe o no es válido, detener la publicación y reportar el valor inválido y su corrección sugerida; no pedir datos adicionales ni sustituirlo silenciosamente.

Si falta una columna requerida o hay pasos incompletos, detenerse y reportar las filas/casos afectados antes de publicar.

# VALIDACIONES

## HU-001 Test Plan Obligatorio

El Test Plan de Azure DevOps es requerido. Aceptar nombre, ID o URL.

Si no se proporciona:

Detener ejecución.

Mostrar:

"Debe indicar el Test Plan de Azure DevOps."

## HU-002 Historia de Usuario Obligatoria

El nombre de la Historia de Usuario es requerido. Usarlo para localizar la Historia dentro del Test Plan y sus suites; no pedir su ID.

Si no se proporciona:

Detener ejecución.

Mostrar:

"Debe indicar el nombre de la Historia de Usuario."

## HU-003 Resolución en Azure DevOps

Resolver el Test Plan por nombre, ID o URL y obtener de él la organización y el proyecto. Buscar dentro del plan la Historia de Usuario por el nombre proporcionado y resolver su ID y la suite asociada.

Si no se encuentra el plan, la historia o una suite correspondiente:

Estado:
RECHAZADO

Mensaje:

"No fue posible localizar el Test Plan, la Historia de Usuario o su suite asociada en Azure DevOps."

Si el nombre coincide con más de una Historia dentro del plan, no elegir arbitrariamente. Mostrar los títulos e IDs candidatos y solicitar que el usuario precise el nombre de la Historia.

## HU-004 Estado

Validar que la Historia de Usuario permita asociación de Test Cases.

Si se encuentra cerrada, removida o no disponible:

Detener la publicación y mostrar advertencia, sin solicitar datos adicionales:

"La Historia de Usuario se encuentra en estado [Estado]; no se asociaron Test Cases."

# ASOCIACIÓN DE TEST CASES

Una vez validada la Historia de Usuario:

Buscar primero si cada Test Case ya existe en la suite de la Historia de Usuario (suite del test plan indicado), no en todo el proyecto. Comparar por título exacto con los casos de esa suite. No agregar ni modificar etiquetas (Tags): usar solo las que indique el usuario en la solicitud. Si ya existe, reutilizarlo y no crear un duplicado. Si un caso existente tiene el mismo título pero sus pasos difieren de la fuente, no modificarlo ni crear un duplicado; detener la publicación y reportar el ID de Azure DevOps y las diferencias encontradas. Crear únicamente los casos faltantes, preservando los datos y pasos de la fuente.

Asociar cada Test Case existente o creado mediante la relación de Azure DevOps que muestra el vínculo `Tests`:

Microsoft.VSTS.Common.TestedBy-Forward desde la Historia de Usuario, o Microsoft.VSTS.Common.TestedBy-Reverse desde el Test Case.

No usar una relación genérica distinta cuando exista el vínculo `Tests`. Verificar que la relación se haya guardado y apunte a la Historia de Usuario correcta.

Mantener trazabilidad:

Historia de Usuario
      ↓
Test Case
      ↓
Pasos de Prueba

Consultar los casos que ya contiene la suite resuelta desde el Test Plan. Si es una suite basada en requisitos asociada a la Historia de Usuario, comprobar si el vínculo `Tests` incorpora automáticamente cada caso. Agregarlo por separado solo si no aparece y se tienen permisos. Nunca eliminar ni reemplazar casos existentes de la suite.

# AUTENTICACIÓN Y PUBLICACIÓN SEGURA

- Leer el PAT de la variable de entorno de usuario `ADO_PAT` con `[Environment]::GetEnvironmentVariable('ADO_PAT', 'User')`. Enviarlo solo en la cabecera `Authorization: Basic` (base64 de `:PAT`) hacia dev.azure.com.
- No solicitar, aceptar, imprimir ni guardar el PAT en el chat, archivos, skills, temporales o registros.
- Si la variable `ADO_PAT` no existe o está vacía, detenerse e indicar: "Falta la variable de entorno ADO_PAT (usuario)."; no solicitar el PAT en el chat.
- Si la autenticación falla con 401 o 403, detenerse e indicar que el PAT es inválido o no tiene permisos; no solicitar credenciales ni datos adicionales.
- Validar los datos y detectar duplicados antes de realizar cambios.
- Si una operación falla, no reintentar a ciegas. Consultar el estado actual primero y reportar cualquier resultado parcial con los IDs creados y pendientes.
- No declarar éxito sin verificar en Azure DevOps los Test Cases, sus pasos, las relaciones y, si aplica, la suite.

# INFORMACIÓN A MOSTRAR ANTES DE LA CARGA

Test Plan:
[Nombre, ID o URL]

Suite:
[Nombre e ID]

Historia de Usuario:
[Nombre e ID resuelto por Azure DevOps]

Proyecto:
[Proyecto obtenido del Test Plan]

Fuente de Test Cases:
[Agente o archivo encontrado]

Test Cases en la fuente:
[N]

Test Cases existentes a reutilizar:
[N]

Test Cases nuevos a crear:
[N]

Relaciones a crear:
[N]

Estado:
Listo para Publicación

# VALIDACIÓN FINAL

Antes de publicar verificar:

✅ Historia de Usuario válida

✅ Historia de Usuario accesible

✅ Test Cases válidos

✅ Sin errores bloqueantes

✅ Trazabilidad completa

✅ Sin duplicados

✅ Pasos completos y en el mismo orden que la fuente

✅ Area Path, estado y asignación válidos

✅ Test Cases visibles en la suite indicada, si aplica

Si alguna validación falla:

No iniciar la publicación. Si hubo cambios parciales antes del fallo, informar exactamente qué se creó o vinculó y qué falta; no reportar éxito total.

# RESULTADO ESPERADO

Al finalizar mostrar:

Historia de Usuario:
[Nombre e ID resuelto por Azure DevOps]

Test Cases creados:
[N]

Test Cases existentes reutilizados:
[N]

Relaciones creadas:
[N]

Casos visibles en la suite:
[N o No aplica]

Correspondencia ID de origen → ID Azure DevOps:
Correspondencia ID de origen → ID Azure DevOps: listar cada par en formato "TC-001 → 12345" dentro de la respuesta final.

Errores o pendientes:
[Detalle o Ninguno]

Estado:
PUBLICADO EXITOSAMENTE