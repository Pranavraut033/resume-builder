; Claude Desktop, Codex and other assistants connected over MCP run the bundled
; node.exe themselves (udaan-mcp.cmd), so it can still be running after Udaan has
; quit. NSIS can't overwrite it then and stops at an Abort/Retry/Ignore box.
; Stops everything running from this install's resources folder, by full path, so
; the user's other Node programs are left alone.
; If PowerShell is blocked, nothing is stopped and the installer behaves as before.
!macro NSIS_HOOK_PREINSTALL
  ; The template asks this right after the hook. Ask first, so that Cancel does not
  ; leave Udaan open without its server.
  !insertmacro CheckIfAppIsRunning "${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
  ; Passed as a variable: a user name with an apostrophe would break the command.
  ; The filter checks it is set: without it, any program in a 'resources' folder matches.
  System::Call 'kernel32::SetEnvironmentVariable(t "UDAAN_DIR", t "$INSTDIR")'
  ; Get-CimInstance, not Get-Process: this installer is 32-bit, and Get-Process
  ; can't read the path of a 64-bit program from there.
  nsExec::Exec /TIMEOUT=30000 `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "Get-CimInstance Win32_Process | Where-Object { $$env:UDAAN_DIR -and $$_.ExecutablePath -and $$_.ExecutablePath.IndexOf($$env:UDAAN_DIR + '\resources\', [StringComparison]::OrdinalIgnoreCase) -ge 0 } | ForEach-Object { Stop-Process -Id $$_.ProcessId -Force }"`
  Pop $0
  Sleep 500
!macroend
