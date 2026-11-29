#!/data/data/com.termux/files/usr/bin/sh
# Cogni on an Android phone. Run this inside Termux (install Termux from F-Droid, not the Play Store):
#   curl -fsSL https://cogni.dwenlite.space/p | sh        (it asks for the code)
# It installs the helper for Termux only (no root), keeps it running, and lets Cogni control THIS phone through the phone's own Wireless debugging.
set -eu

SITE="${COGNI_SITE:-https://cogni.dwenlite.space}"
HOME_DIR="${DWENLITE_HOME:-$HOME/.dwenlite}"
CODE="${1:-}"
say() { printf '%s\n' "$*"; }
die() { printf '\nSomething went wrong: %s\n' "$*" >&2; exit 1; }

command -v pkg >/dev/null 2>&1 || die "This is meant to run inside the Termux app on an Android phone (get Termux from F-Droid)."

say "Updating Termux first (this avoids most install errors). It can take a few minutes..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -y >/dev/null 2>&1 || pkg update -y || true
apt-get -y -o Dpkg::Options::="--force-confnew" full-upgrade >/dev/null 2>&1 || pkg upgrade -y || true
say "Installing what Cogni needs (Node.js, adb and curl)..."
pkg install -y nodejs android-tools curl openssl || die "could not install the packages. Check your internet connection and try again."
# an old Termux with newer packages can leave programs that will not start: say so plainly instead of failing later
node -v >/dev/null 2>&1 && curl --version >/dev/null 2>&1 || die "Termux's programs do not match each other yet. Run these three lines, then run this command again:
  termux-change-repo
  pkg update -y && pkg upgrade -y
  pkg install -y nodejs curl openssl android-tools"
NODE_BIN="$(command -v node)"
MAJOR="$("$NODE_BIN" -p 'process.versions.node.split(".")[0]')"
[ "$MAJOR" -ge 18 ] 2>/dev/null || die "Node.js $MAJOR is too old. Run: pkg upgrade -y"

say "Getting the latest Cogni helper..."
mkdir -p "$HOME_DIR/agent"
curl -fsSL --max-time 90 "$SITE/dwenlite-agent.mjs" -o "$HOME_DIR/agent/dwenlite-agent.mjs.new" || die "could not download the helper from $SITE"
grep -q "export const VERSION" "$HOME_DIR/agent/dwenlite-agent.mjs.new" || die "the download did not look right"
mv "$HOME_DIR/agent/dwenlite-agent.mjs.new" "$HOME_DIR/agent/dwenlite-agent.mjs"

if [ -z "$CODE" ]; then
  if [ -r /dev/tty ]; then printf 'Type the code from Cogni (Your devices > Add a computer > Android phone): ' >/dev/tty; read -r CODE </dev/tty; else die "no code given. Run: sh phone.sh ABCD-EFGH"; fi
fi
say "Connecting this phone..."
"$NODE_BIN" "$HOME_DIR/agent/dwenlite-agent.mjs" pair "$CODE" || die "the code was not accepted. Make a new one in Cogni and try again."

# a small runner that restarts the helper if it ever stops (but not when you removed this phone in Cogni)
cat > "$HOME_DIR/run.sh" <<RUN
#!/data/data/com.termux/files/usr/bin/sh
D="$HOME_DIR"
LOCK="\$D/.running"
if [ -f "\$LOCK" ] && kill -0 "\$(cat "\$LOCK" 2>/dev/null)" 2>/dev/null; then exit 0; fi
echo \$\$ > "\$LOCK"
trap 'rm -f "\$LOCK"' EXIT
command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock
while true; do
  [ -f "\$D/helper.log" ] && [ "\$(wc -c < "\$D/helper.log")" -gt 2097152 ] && rm -f "\$D/helper.log"
  "$NODE_BIN" "\$D/agent/dwenlite-agent.mjs" run >> "\$D/helper.log" 2>&1
  code=\$?
  [ "\$code" -eq 2 ] && break
  if [ "\$code" -eq 1 ]; then sleep 60; else sleep 5; fi
done
RUN
chmod +x "$HOME_DIR/run.sh"

# start it now, and again whenever the phone restarts (that part needs the Termux:Boot app)
mkdir -p "$HOME/.termux/boot"
cat > "$HOME/.termux/boot/cogni.sh" <<BOOT
#!/data/data/com.termux/files/usr/bin/sh
sh "$HOME_DIR/run.sh" >/dev/null 2>&1 &
BOOT
chmod +x "$HOME/.termux/boot/cogni.sh"
nohup sh "$HOME_DIR/run.sh" >/dev/null 2>&1 &

cat > "$HOME_DIR/uninstall.sh" <<UN
#!/bin/sh
[ -f "$HOME_DIR/.running" ] && kill "\$(cat "$HOME_DIR/.running")" >/dev/null 2>&1 || true
rm -f "\$HOME/.termux/boot/cogni.sh"
rm -rf "$HOME_DIR" "\${XDG_CONFIG_HOME:-\$HOME/.config}/dwenlite"
echo "Cogni helper removed. You can also remove this phone in Cogni."
UN
chmod +x "$HOME_DIR/uninstall.sh"

say ""
say "Done. This phone is connected to Cogni."
say "Next, in Cogni open Your devices, tap this phone, then Let Cogni control this phone and follow the steps."
say "Tips: in Android settings, set Termux's battery use to Unrestricted so it keeps running. Install the Termux:Boot app if you want it to start after a restart."
say "To remove it later: sh $HOME_DIR/uninstall.sh"
