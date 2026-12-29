param(
  [string]$XlsxPath = 'C:\Dev\qa-workspace\salida\Casos_de_prueba.xlsx',
  [int]$PlanId = 536877,
  [int]$SuiteId = 536879,
  [int]$StoryId = 536875,
  [string]$Project = 'UI',
  [switch]$Apply
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$org = 'https://dev.azure.com/bizagidev'

# Lee la hoja 1 del XLSX y devuelve las filas como objetos (sin dependencias externas).
function Read-Xlsx([string]$path) {
  $zip = [IO.Compression.ZipFile]::OpenRead($path)
  try {
    $reader = New-Object IO.StreamReader($zip.GetEntry('xl/sharedStrings.xml').Open(), [Text.Encoding]::UTF8)
    $sst = [xml]$reader.ReadToEnd(); $reader.Close()
    $strings = @()
    foreach ($si in $sst.sst.si) { $strings += ,(($si.SelectNodes('.//*[local-name()="t"]') | ForEach-Object { $_.'#text' }) -join '') }
    $reader = New-Object IO.StreamReader($zip.GetEntry('xl/worksheets/sheet1.xml').Open(), [Text.Encoding]::UTF8)
    $sheet = [xml]$reader.ReadToEnd(); $reader.Close()
    $rows = @()
    foreach ($r in $sheet.worksheet.sheetData.row) {
      if ([int]$r.r -eq 1) { continue }
      $h = @{}
      foreach ($c in $r.c) {
        $col = $c.r -replace '\d', ''
        $v = [string]$c.v
        if ($c.t -eq 's' -and $v) { $v = $strings[[int]$v] }
        $h[$col] = $v
      }
      $rows += [pscustomobject]@{ ID = $h['A']; Title = $h['C']; Action = $h['E']; Expected = $h['F']; Area = $h['G']; Assigned = $h['H']; State = $h['I']; Tags = $h['J'] }
    }
    return $rows
  } finally { $zip.Dispose() }
}

# Convierte el texto de un paso a HTML seguro para el campo Steps de Azure.
function ConvertTo-StepHtml([string]$text) {
  return [Security.SecurityElement]::Escape($text) -replace "`r?`n", '&lt;br/&gt;'
}

# Construye el XML de pasos de Azure. Devuelve $null si el caso no tiene pasos válidos.
function New-StepsXml($rows) {
  $steps = @($rows | Where-Object { $_.Action -and $_.Expected })
  if ($steps.Count -eq 0) { return $null }
  $sb = New-Object Text.StringBuilder
  [void]$sb.Append("<steps id=`"0`" last=`"$($steps.Count + 1)`">")
  $id = 2
  foreach ($s in $steps) {
    $a = ConvertTo-StepHtml $s.Action
    $e = ConvertTo-StepHtml $s.Expected
    [void]$sb.Append("<step id=`"$id`" type=`"ValidateStep`"><parameterizedString isformatted=`"true`">&lt;DIV&gt;&lt;P&gt;$a&lt;/P&gt;&lt;/DIV&gt;</parameterizedString><parameterizedString isformatted=`"true`">&lt;DIV&gt;&lt;P&gt;$e&lt;/P&gt;&lt;/DIV&gt;</parameterizedString><description/></step>")
    $id++
  }
  [void]$sb.Append('</steps>')
  return $sb.ToString()
}

function Get-Headers {
  $pat = [Environment]::GetEnvironmentVariable('ADO_PAT', 'User')
  if (-not $pat) { throw 'Falta la variable de entorno ADO_PAT (usuario).' }
  $h = @{ Authorization = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes(":$pat")) }
  $pat = $null
  return $h
}

function Invoke-Ado($method, $uri, $headers, $bodyObj, $contentType = 'application/json') {
  $params = @{ Method = $method; Uri = $uri; Headers = $headers }
  if ($null -ne $bodyObj) {
    if ($bodyObj -isnot [array]) { $bodyObj = @($bodyObj) }
    $json = ConvertTo-Json -InputObject $bodyObj -Depth 10
    $params.Body = [Text.Encoding]::UTF8.GetBytes($json)
    $params.ContentType = $contentType
  }
  return Invoke-RestMethod @params
}

# --- 1. Leer fuente y agrupar por ID ---
$rows = Read-Xlsx $XlsxPath
$cases = $rows | Group-Object ID | ForEach-Object {
  $title = ($_.Group | Where-Object { $_.Title } | Select-Object -First 1).Title
  $first = $_.Group[0]
  [pscustomobject]@{
    OriginId = $_.Name
    Title = $title
    Steps = New-StepsXml $_.Group
    StepCount = @($_.Group | Where-Object { $_.Action -and $_.Expected }).Count
    Area = $first.Area; Assigned = $first.Assigned; State = $first.State; Tags = $first.Tags
    Pending = ($title -match '\[PENDIENTE\]') -or (@($_.Group | Where-Object { $_.Action -match 'Por confirmar' -or $_.Expected -match 'Por confirmar' }).Count -gt 0)
  }
}

$pending = @($cases | Where-Object { $_.Pending })
if ($pending.Count -gt 0) {
  Write-Host "Casos pendientes de aclaración, no se publicarán: $($pending.OriginId -join ', ')"
}
$cases = @($cases | Where-Object { -not $_.Pending })
if ($cases.Count -eq 0) {
  Write-Host 'No hay casos completos para publicar.'
  exit 1
}

# Validación previa: nada se crea sin título y pasos.
$invalid = @($cases | Where-Object { -not $_.Title -or -not $_.Steps })
if ($invalid.Count -gt 0) {
  Write-Host "ABORTADO: casos sin título o sin pasos: $($invalid.OriginId -join ', ')"
  exit 1
}

# --- 2. Leer la suite y detectar casos existentes (solo lectura) ---
$headers = Get-Headers
$suite = Invoke-Ado 'GET' "$org/$Project/_apis/testplan/Plans/$PlanId/Suites/$SuiteId/TestCase?api-version=7.0" $headers $null
$suiteIds = @($suite.value | ForEach-Object { $_.workItem.id })
$existing = @()
if ($suiteIds.Count -gt 0) {
  $existing = (Invoke-Ado 'GET' "$org/$Project/_apis/wit/workitems?ids=$($suiteIds -join ',')&fields=System.Title,System.Tags&api-version=7.0" $headers $null).value
}

$plan = foreach ($c in $cases) {
  $match = $existing | Where-Object { $_.fields.'System.Title' -eq $c.Title } | Select-Object -First 1
  [pscustomobject]@{
    Origin = $c.OriginId; Title = $c.Title; Pasos = $c.StepCount
    Accion = $(if ($match) { "Existe (ID $($match.id)), no se crea" } else { 'Crear y vincular' })
  }
}

Write-Host "Fuente: $($cases.Count) casos válidos. Suite $SuiteId tiene $($suiteIds.Count) casos."
$plan | Format-Table -AutoSize | Out-String -Width 250 | Write-Host

if (-not $Apply) {
  Write-Host 'Modo solo lectura. Usa -Apply para crear y vincular los casos marcados como "Crear y vincular".'
  exit 0
}

# --- 3. Crear, verificar y vincular (solo con -Apply) ---
$created = @()
foreach ($c in $cases) {
  if (($plan | Where-Object { $_.Origin -eq $c.OriginId }).Accion -ne 'Crear y vincular') { continue }
  $ops = @(
    @{ op = 'add'; path = '/fields/System.Title'; value = $c.Title },
    @{ op = 'add'; path = '/fields/System.AreaPath'; value = $c.Area },
    @{ op = 'add'; path = '/fields/System.State'; value = $c.State },
    @{ op = 'add'; path = '/fields/System.Tags'; value = $c.Tags },
    @{ op = 'add'; path = '/fields/Microsoft.VSTS.TCM.Steps'; value = $c.Steps }
  )
  if ($c.Assigned) { $ops += @{ op = 'add'; path = '/fields/System.AssignedTo'; value = $c.Assigned } }

  $item = Invoke-Ado 'POST' "$org/$Project/_apis/wit/workitems/`$Test Case?api-version=7.0" $headers $ops 'application/json-patch+json'

  # Verificar que el caso se guardó con pasos antes de vincularlo.
  $check = Invoke-Ado 'GET' "$org/$Project/_apis/wit/workitems/$($item.id)?api-version=7.0" $headers $null
  $savedSteps = ([regex]::Matches([string]$check.fields.'Microsoft.VSTS.TCM.Steps', '<step ')).Count
  if ($savedSteps -ne $c.StepCount -or -not $check.fields.'System.Title') {
    Write-Host "ERROR: $($item.id) guardado con $savedSteps pasos (esperados $($c.StepCount)). No se vinculó."
    $created += [pscustomobject]@{ Origin = $c.OriginId; Id = $item.id; Estado = 'Sin pasos, no vinculado' }
    continue
  }

  $link = @( @{ op = 'add'; path = '/relations/-'; value = @{ rel = 'Microsoft.VSTS.Common.TestedBy-Reverse'; url = "$org/_apis/wit/workItems/$StoryId" } } )
  $null = Invoke-Ado 'PATCH' "$org/$Project/_apis/wit/workitems/$($item.id)?api-version=7.0" $headers $link 'application/json-patch+json'
  $created += [pscustomobject]@{ Origin = $c.OriginId; Id = $item.id; Estado = "Creado con $savedSteps pasos y vinculado a $StoryId" }
}
$created | Format-Table -AutoSize | Out-String -Width 250 | Write-Host
