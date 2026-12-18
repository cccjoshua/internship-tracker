#!/bin/bash
# Internship Tracker · install on macOS. Double-click in Finder (or run ./install.command).
# Checks Python, starts the tracker at login with a LaunchAgent, and opens it. Your data stays in ./data.
# Run it again after moving the folder; uninstall.command undoes it (your data is kept).
set -u
cd "$(dirname "$0")" || exit 1
REPO="$PWD"
LABEL="local.internship-tracker"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
PORT=8765
say() { printf '%s\n' "$*"; }
fail() { say ""; say "✗ $*"; say ""; read -r -p "Press Return to close this window." _; exit 1; }

say "Internship Tracker · install"
say "Folder: $REPO"
say ""

# 1. Python 3.9 or newer (the app needs nothing else)
PY=""
for c in "$(command -v python3 2>/dev/null)" /opt/homebrew/bin/python3 /usr/local/bin/python3 /Library/Frameworks/Python.framework/Versions/Current/bin/python3; do
  [ -n "$c" ] && [ -x "$c" ] || continue
  if "$c" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)' 2>/dev/null; then PY="$c"; break; fi
done
if [ -z "$PY" ]; then
  fail "Python 3.9 or newer was not found. Install it from https://www.python.org/downloads/macos/ (or run: xcode-select --install), then double-click install.command again."
fi
say "✓ Python: $PY ($("$PY" -c 'import platform; print(platform.python_version())'))"

# 2. Do not start a second copy if another LaunchAgent already runs this tracker
for f in "$HOME"/Library/LaunchAgents/*.plist; do
  [ -f "$f" ] || continue
  [ "$f" = "$PLIST" ] && continue
  if grep -q "$REPO/server.py" "$f" 2>/dev/null; then
    fail "$(basename "$f") already starts this tracker. Nothing was changed. Keep that one, or unload it first: launchctl bootout gui/$(id -u) \"$f\""
  fi
done

# 3. The LaunchAgent: starts at login, restarts after a crash or an update
mkdir -p "$REPO/data" "$HOME/Library/LaunchAgents"
launchctl bootout "gui/$(id -u)/$LABEL" >/dev/null 2>&1
cat > "$PLIST" <<PLISTEOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array><string>$PY</string><string>$REPO/server.py</string><string>--no-browser</string><string>--port</string><string>$PORT</string></array>
  <key>WorkingDirectory</key><string>$REPO</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$REPO/data/server.log</string>
  <key>StandardErrorPath</key><string>$REPO/data/server.log</string>
</dict>
</plist>
PLISTEOF
launchctl bootstrap "gui/$(id -u)" "$PLIST" || fail "macOS did not accept the LaunchAgent ($PLIST)."
say "✓ Starts at login: $PLIST"

# 4. Wait for the server, then open it
for _ in $(seq 1 30); do
  if curl -fsS -o /dev/null "http://127.0.0.1:$PORT/"; then
    say "✓ Running at http://127.0.0.1:$PORT"
    open "http://127.0.0.1:$PORT/"
    say ""
    say "Next: Safari › File › Add to Dock (or Chrome's Install icon) to use it as a Mac app."
    say "To remove it later, double-click uninstall.command. Your data stays in $REPO/data."
    say ""
    read -r -p "Press Return to close this window." _
    exit 0
  fi
  sleep 0.5
done
fail "The server did not answer on port $PORT. If another app uses that port, see the last lines of $REPO/data/server.log."
