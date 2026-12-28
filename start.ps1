# Avvia (o riavvia) la pagina, senza finestra e fuori dalla sessione di chi chiama: la crea il servizio WMI, quindi non muore con quella.
# Starts (or restarts) the page, with no window. It says so only once the page really answers.
$ErrorActionPreference = 'Stop'
$italian = $PSUICulture -like 'it*'
function Select-Text($it, $en) { if ($italian) { $it } else { $en } }

$server = Join-Path $PSScriptRoot 'server.mjs'
$data = Join-Path $PSScriptRoot '.data'
$log = Join-Path $data 'server.log'
$settings = Join-Path $PSScriptRoot 'settings.json'
$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (-not $node) { throw (Select-Text 'Non trovo Node.js: si installa da nodejs.org' 'Cannot find Node.js: install it from nodejs.org') }

# una porta non valida non si usa, come fa il server: lo dice la pagina, e intanto vale quella di sempre
function Test-Port($value) { "$value" -match '^\d{1,5}$' -and [int]"$value" -gt 0 -and [int]"$value" -lt 65536 }
$port = 8790
if (Test-Port $env:PORT) { $port = $env:PORT }
elseif (Test-Path $settings) {
  try { $chosen = (Get-Content $settings -Raw -Encoding UTF8 | ConvertFrom-Json).port; if (Test-Port $chosen) { $port = $chosen } } catch { }
}

# si ferma solo questo server, riconosciuto dal suo percorso intero
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -and $_.CommandLine.Contains("`"$server`"") } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 500

New-Item -ItemType Directory -Force $data | Out-Null
Set-Content $log '' -Encoding UTF8
$hidden = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }
$command = "cmd.exe /d /s /c `"set PORT=$port&& `"$node`" `"$server`" >> `"$log`" 2>&1`""
$arguments = @{ CommandLine = $command; CurrentDirectory = $PSScriptRoot; ProcessStartupInformation = $hidden }
$made = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments $arguments

$url = "http://localhost:$port/office"
$deadline = (Get-Date).AddSeconds(15)
while ($made.ReturnValue -eq 0 -and (Get-Date) -lt $deadline) {
  Start-Sleep -Milliseconds 300
  $mine = Get-CimInstance Win32_Process -Filter "Name='node.exe' AND ParentProcessId=$($made.ProcessId)"
  if (-not $mine) { if (Get-Process -Id $made.ProcessId -ErrorAction SilentlyContinue) { continue } else { break } }
  # deve rispondere proprio lui: la porta potrebbe averla un altro programma
  $owner = (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue |
    Where-Object LocalAddress -eq '127.0.0.1').OwningProcess
  if ($owner -ne $mine.ProcessId) { continue }
  try { $code = (Invoke-WebRequest "http://127.0.0.1:$port/office" -UseBasicParsing -TimeoutSec 3).StatusCode } catch { continue }
  if ($code -eq 200) { Select-Text "Avviata: $url" "Started: $url"; exit 0 }
}
Select-Text 'La pagina non è partita. Ultime righe del registro:' 'The page did not start. Last lines of the log:'
Get-Content $log -Encoding UTF8 -Tail 12
Select-Text "Registro: $log" "Log: $log"
exit 1
