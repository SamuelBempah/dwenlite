# Dwenlite for Windows, installed from PowerShell. No download to double-click, no administrator needed.
#
#   & ([scriptblock]::Create((irm https://cogni.dwenlite.space/get.ps1)))
#
# It asks for the code from Dwenlite Home > Add a computer: paste it and press Enter. (To skip the question, add -Code ABCD-EFGH.) You can read every line of this file before running it:
# open https://cogni.dwenlite.space/get.ps1 in a browser. It puts a private copy of Node.js, the helper and a few small scripts in
# %LOCALAPPDATA%\Dwenlite, adds a Startup shortcut, and pairs this computer with your account.
param(
  [string]$Code = '',
  [string]$Site = 'https://cogni.dwenlite.space',
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Dwenlite')
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }
function Say([string]$m) { Write-Host $m }
function Stop-Here([string]$m) { Write-Host ''; Write-Host "Something went wrong: $m" -ForegroundColor Red; return }

try {
  if (-not $Code) { $Code = Read-Host 'Type the code from Dwenlite Home (Add a computer)' }
  $Code = ($Code -replace '\s', '').ToUpper()
  if ($Code -notmatch '^[A-Z0-9-]{4,20}$') { Stop-Here 'That does not look like a code. It is 8 letters and numbers, like K7M2-QX4P.'; return }

  Say 'Setting up Dwenlite...'
  New-Item -ItemType Directory -Force -Path (Join-Path $InstallDir 'agent') | Out-Null

  # stop an older copy first, so its files can be replaced
  Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*Dwenlite*' -and $_.ProcessId -ne $PID -and ($_.Name -eq 'node.exe' -or $_.Name -eq 'wscript.exe' -or $_.Name -eq 'powershell.exe') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Milliseconds 800

  # 1. the small scripts that keep the helper running
  foreach ($f in 'run.ps1', 'tray.ps1', 'uninstall.ps1', 'launch.vbs', 'dwenlite.ico') {
    Invoke-WebRequest "$Site/installer-files/$f" -OutFile (Join-Path $InstallDir $f) -TimeoutSec 120
  }

  # 2. a private copy of Node.js (checked against the checksum nodejs.org publishes)
  $node = Join-Path $InstallDir 'node\node.exe'
  $ready = $false
  if (Test-Path $node) { try { $v = (& $node -v).TrimStart('v'); if ([int]$v.Split('.')[0] -ge 22) { $ready = $true } } catch { } }
  if (-not $ready) {
    Say 'Getting the helper runtime (one time, about 30 MB)...'
    $real = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
    $arch = if ($real -eq 'ARM64') { 'arm64' } else { 'x64' }
    $idx = Invoke-RestMethod 'https://nodejs.org/dist/index.json' -TimeoutSec 60
    $ver = ($idx | Where-Object { $_.version -like 'v22.*' } | Select-Object -First 1).version
    if (-not $ver) { Stop-Here 'Could not find the runtime to download. Check your internet connection and try again.'; return }
    $name = "node-$ver-win-$arch.zip"
    $zip = Join-Path $env:TEMP "dwenlite-$name"
    Invoke-WebRequest "https://nodejs.org/dist/$ver/$name" -OutFile $zip -TimeoutSec 900
    $sums = (Invoke-RestMethod "https://nodejs.org/dist/$ver/SHASUMS256.txt" -TimeoutSec 60) -split "`n"
    $want = ($sums | Where-Object { $_ -match [regex]::Escape($name) + '\s*$' } | Select-Object -First 1)
    $want = if ($want) { ($want -split '\s+')[0].ToLower() } else { '' }
    $got = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
    if (-not $want -or $want -ne $got) { Remove-Item $zip -Force -ErrorAction SilentlyContinue; Stop-Here 'The runtime download did not match its checksum, so it was not installed.'; return }
    $tmp = Join-Path $env:TEMP 'dwenlite-node-extract'
    if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
    Expand-Archive -Path $zip -DestinationPath $tmp -Force
    $inner = Get-ChildItem $tmp -Directory | Select-Object -First 1
    $dest = Join-Path $InstallDir 'node'
    if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
    Move-Item $inner.FullName $dest
    Remove-Item $zip -Force -ErrorAction SilentlyContinue
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }

  # 3. the helper (it keeps itself up to date after this)
  Say 'Getting the latest Dwenlite helper...'
  $agentFile = Join-Path $InstallDir 'agent\dwenlite-agent.mjs'
  Invoke-WebRequest "$Site/dwenlite-agent.mjs" -OutFile $agentFile -TimeoutSec 120
  if (-not (Select-String -Path $agentFile -Pattern 'export const VERSION' -Quiet)) { Stop-Here 'The helper download did not look right.'; return }

  # 4. start with Windows, and a Start menu entry
  $wscript = Join-Path $env:SystemRoot 'System32\wscript.exe'
  $launch = Join-Path $InstallDir 'launch.vbs'
  $icon = Join-Path $InstallDir 'dwenlite.ico'
  $shell = New-Object -ComObject WScript.Shell
  $lnk = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Startup')) 'Dwenlite.lnk'))
  $lnk.TargetPath = $wscript; $lnk.Arguments = "`"$launch`""; $lnk.IconLocation = $icon; $lnk.WindowStyle = 7; $lnk.Save()
  $menu = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Programs')) 'Dwenlite (start the helper).lnk'))
  $menu.TargetPath = $wscript; $menu.Arguments = "`"$launch`""; $menu.IconLocation = $icon; $menu.Save()
  Set-Content -Path (Join-Path ([Environment]::GetFolderPath('Programs')) 'Dwenlite Home.url') -Value "[InternetShortcut]`r`nURL=$Site/dwenlite-home`r`nIconFile=$icon`r`nIconIndex=0"
  $key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Dwenlite' # so it can be removed from Settings > Apps
  New-Item -Path $key -Force | Out-Null
  New-ItemProperty -Path $key -Name DisplayName -Value 'Dwenlite' -Force | Out-Null
  New-ItemProperty -Path $key -Name Publisher -Value 'Dwenlite' -Force | Out-Null
  New-ItemProperty -Path $key -Name DisplayIcon -Value $icon -Force | Out-Null
  New-ItemProperty -Path $key -Name UninstallString -Value "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$InstallDir\uninstall.ps1`" -InstallDir `"$InstallDir`" -RemoveFiles" -Force | Out-Null
  Remove-Item (Join-Path $env:APPDATA 'Dwenlite\removed.flag') -Force -ErrorAction SilentlyContinue

  # 5. connect this computer to your account with the code
  Say 'Connecting this computer...'
  $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue' # the helper reports a wrong code on its error stream
  $out = & $node $agentFile pair $Code 2>&1
  $exit = $LASTEXITCODE; $ErrorActionPreference = $prev
  if ($exit -ne 0) { Stop-Here ("The code was not accepted. " + (($out | Out-String).Trim()) + " Make a new code in Dwenlite Home and run the command again."); return }

  Start-Process -FilePath $wscript -ArgumentList "`"$launch`""
  Write-Host ''
  Write-Host 'Done. This computer is connected to your Dwenlite account.' -ForegroundColor Green
  Write-Host 'Dwenlite runs quietly in the background, starts when you sign in, and keeps itself up to date.'
  Write-Host "To remove it later, use Settings > Apps > Dwenlite."
  Write-Host ''
  Write-Host 'If Windows Security ever blocks an action (screenshots can look like a screen-capture tool to it), allow the Dwenlite folder.' -ForegroundColor Yellow
  Write-Host 'Open PowerShell as administrator and run:   Add-MpPreference -ExclusionPath "$env:LOCALAPPDATA\Dwenlite"'
} catch {
  Stop-Here $_.Exception.Message
}
