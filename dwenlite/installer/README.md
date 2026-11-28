# Dwenlite for Windows (installer)

`build.sh` produces `public/Dwenlite-Setup.exe` (served at https://www.dwenlite.space/Dwenlite-Setup.exe).

- Needs `nsis` (`apt install nsis`) and Python with Pillow. Run `./installer/build.sh` after changing anything in this folder.
- The installer needs no administrator rights. It puts a private copy of Node.js, the helper (`dwenlite-agent.mjs`) and these scripts in `%LOCALAPPDATA%\Dwenlite`, pairs the computer with the short code from Dwenlite Home, and adds a Startup shortcut.
- `run.ps1` keeps the helper running and restarts it; the helper updates itself from the website.
- `tray.ps1` is the icon near the clock (status, open Home, Ctrl+Alt+D to ask something).
- The installer is not code-signed, so Windows SmartScreen shows "Windows protected your PC" the first time. A code-signing certificate removes that.

## Installing from PowerShell (no exe, no SmartScreen warning)

`public/get.ps1` is the same installer as a script: `& ([scriptblock]::Create((irm https://www.dwenlite.space/get.ps1)))` (it asks for the code; `-Code ABCD-EFGH` skips the question). It downloads the small scripts from `public/installer-files/` (copies of `run.ps1`, `tray.ps1`, `uninstall.ps1`, `launch.vbs`, `dwenlite.ico`: update both places when you change one), checks Node.js against its published checksum, and adds a Settings > Apps entry. `vercel.json` serves it as plain text.
