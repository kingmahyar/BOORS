#!/bin/sh
# BourseYar for Android: one-time installer. Run inside Termux:   sh android/install.sh
# Everything runs on this phone. Nothing is sent anywhere except the market-data requests.
set -e
SRC="$(cd "$(dirname "$0")/.." && pwd)"
BASE="$HOME/bourse"; APP="$BASE/app"; DATA="$BASE/data"
say() { printf '\n== %s\n' "$*"; }

[ -n "$PREFIX" ] && [ -d "$PREFIX/bin" ] || { echo "This must be run inside the Termux app (F-Droid or GitHub version)."; exit 1; }

say "1/6  Installing Node.js and Termux:API tools (needs internet, may take a few minutes)"
apt-get update -y >/dev/null 2>&1 || true
pkg install -y nodejs-lts termux-api unzip
command -v node >/dev/null || { echo "Node.js did not install. Check your internet and run this again."; exit 1; }
NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
[ "$NODE_MAJOR" -ge 20 ] || { echo "Node $NODE_MAJOR is too old (need 20+). Run: pkg upgrade"; exit 1; }

say "2/6  Copying the app to $APP"
mkdir -p "$BASE" "$DATA"
if [ "$SRC" != "$APP" ]; then
  rm -rf "$APP"; mkdir -p "$APP"; cp -R "$SRC"/. "$APP"/
fi
rm -rf "$APP/.git" "$APP/data" "$APP/backups"

say "3/6  Installing the 'bourse' command"
cp "$APP/android/bourse" "$PREFIX/bin/bourse"; chmod 755 "$PREFIX/bin/bourse"

say "4/6  Auto-start after phone reboot (needs the Termux:Boot app)"
mkdir -p "$HOME/.termux/boot"
cp "$APP/android/boot.sh" "$HOME/.termux/boot/bourse"; chmod 755 "$HOME/.termux/boot/bourse"

say "5/6  Backup folder visible in your Files app"
if [ ! -d "$HOME/storage/shared" ]; then
  echo "Allow storage access when Android asks (so backups can be saved to your phone's Files)."
  termux-setup-storage || true; sleep 3
fi
if [ -d "$HOME/storage/shared" ]; then
  mkdir -p "$HOME/storage/shared/BourseYar"
  BY_DATA="$DATA" node "$APP/android/setup-config.mjs" "$HOME/storage/shared/BourseYar" || true
else
  echo "Storage not allowed yet. Later run: termux-setup-storage   then: bourse doctor"
fi

say "6/6  Starting"
bourse start
sleep 2
bourse doctor || true
cat <<MSG

DONE. Open Chrome on this phone and go to:   http://localhost:${PORT:-8765}
Then Chrome menu (3 dots) -> "Install app" / "Add to Home screen".
Useful commands:  bourse status | stop | start | logs | doctor | update
MSG
