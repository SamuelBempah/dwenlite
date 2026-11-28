# Removes Dwenlite from this computer (run by the uninstaller).
param([string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Dwenlite'), [switch]$RemoveFiles)
$ErrorActionPreference = 'SilentlyContinue'
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*Dwenlite*' -and $_.ProcessId -ne $PID -and ($_.Name -eq 'node.exe' -or $_.Name -eq 'powershell.exe' -or $_.Name -eq 'wscript.exe') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-Sleep -Seconds 1
Remove-Item (Join-Path ([Environment]::GetFolderPath('Startup')) 'Dwenlite.lnk') -Force
Remove-Item (Join-Path ([Environment]::GetFolderPath('Programs')) 'Dwenlite (start the helper).lnk') -Force
Remove-Item (Join-Path ([Environment]::GetFolderPath('Programs')) 'Dwenlite Home.url') -Force
Remove-Item (Join-Path $env:APPDATA 'Dwenlite') -Recurse -Force
if ($RemoveFiles) { # used when it was installed with the one-line command: take away the program folder and the Windows 'Apps' entry too
  Remove-Item 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Dwenlite' -Recurse -Force
  Start-Process powershell.exe -WindowStyle Hidden -ArgumentList '-NoProfile','-Command',"Start-Sleep -Seconds 3; Remove-Item -LiteralPath '$InstallDir' -Recurse -Force"
}
exit 0
