@echo off
setlocal

set "PORT=%~1"
if "%PORT%"=="" set "PORT=3000"

echo [File Server] Trying to stop server on port %PORT% ...

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$port=%PORT%; " ^
  "$conns=Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue; " ^
  "if(-not $conns){ Write-Host '[File Server] No listening process found.'; exit 0 }; " ^
  "$pids=$conns | Select-Object -ExpandProperty OwningProcess -Unique; " ^
  "$stopped=0; " ^
  "foreach($pid in $pids){ " ^
  "  $proc=Get-CimInstance Win32_Process -Filter ('ProcessId=' + $pid) -ErrorAction SilentlyContinue; " ^
  "  if($proc -and $proc.Name -ieq 'node.exe' -and $proc.CommandLine -match 'server.js'){ " ^
  "    Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue; " ^
  "    Write-Host ('[File Server] Stopped PID: ' + $pid); " ^
  "    $stopped++; " ^
  "  } " ^
  "}; " ^
  "if($stopped -eq 0){ Write-Host '[File Server] Found listener, but not this server.js process.' }"

echo [File Server] Done.

