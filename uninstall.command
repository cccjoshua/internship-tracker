#!/bin/bash
# Internship Tracker · stop starting at login. Double-click in Finder (or run ./uninstall.command).
# Removes only the LaunchAgent that install.command added. Your data in ./data is not touched.
set -u
LABEL="local.internship-tracker"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
echo "Internship Tracker · uninstall"
launchctl bootout "gui/$(id -u)/$LABEL" >/dev/null 2>&1 && echo "✓ Stopped the tracker" || echo "· It was not running from $LABEL"
if [ -f "$PLIST" ]; then rm -f "$PLIST" && echo "✓ Removed $PLIST"; else echo "· No $PLIST to remove"; fi
echo ""
echo "Your applications, Profile and resumes are still in $(cd "$(dirname "$0")" && pwd)/data."
echo "To delete everything, move this folder to the Trash."
echo ""
read -r -p "Press Return to close this window." _
