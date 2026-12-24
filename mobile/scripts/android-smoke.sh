#!/usr/bin/env bash
# Installs the app on a running emulator and goes through its first minute:
# connect to a clinic, sign in, stay signed in after a restart, switch to Arabic.
# Screenshots and logs go to smoke/. Usage: android-smoke.sh app.apk
set -euo pipefail

APK=$1
APP=tn.physiotherapy.app.preview
mkdir -p smoke
node scripts/fake-clinic.mjs > smoke/server.log 2>&1 &
SERVER=$!

finish() {
  adb logcat -d > smoke/logcat.txt || true
  grep -E 'FATAL EXCEPTION|AndroidRuntime|ReactNativeJS' smoke/logcat.txt | tail -40 || true
  adb exec-out screencap -p > smoke/last.png || true
  kill "$SERVER" || true
}
trap finish EXIT

shot() { adb exec-out screencap -p > "smoke/$1.png"; }

screen() {
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1 || return 1
  adb exec-out cat /sdcard/ui.xml
}

# Prints the centre of the last element whose text or label contains $1, once it is there.
find_on_screen() {
  for _ in $(seq 30); do
    if screen > smoke/ui.xml && python3 scripts/ui-find.py smoke/ui.xml "$1"; then return 0; fi
    sleep 1
  done
  echo "Not on screen after 30 tries: $1. What is there:" >&2
  python3 scripts/ui-find.py smoke/ui.xml >&2 || true
  return 1
}
see() { find_on_screen "$1" > /dev/null; echo "seen: $1"; }
tap() {
  local at
  at=$(find_on_screen "$1")
  # shellcheck disable=SC2086
  adb shell input tap $at
  echo "tapped: $1"
}

adb install -r "$APK"
adb logcat -c
# The link a clinic can share. 10.0.2.2 is this machine, seen from the emulator.
adb shell am start -W -a android.intent.action.VIEW -d "'physiotherapy://connect?url=10.0.2.2:4000'" "$APP"
tap 'Français'
shot 1-connect
tap 'Continuer'
see 'Cabinet Test'
shot 2-found
tap 'Oui, continuer'
tap 'E-mail ou numéro'
adb shell input text 'amine@example.com'
adb shell input keyevent KEYCODE_ESCAPE
tap 'Mot de passe'
adb shell input text 'Demo-Pass-2026'
adb shell input keyevent KEYCODE_ESCAPE
shot 3-login
tap 'Se connecter'
see 'Bonjour Amine'
shot 4-home

# The session is read back from the phone's secure storage.
adb shell am force-stop "$APP"
adb shell monkey -p "$APP" -c android.intent.category.LAUNCHER 1 > /dev/null
see 'Bonjour Amine'

# Arabic restarts the app, right to left.
tap 'Mon compte'
tap 'العربية'
sleep 5
see 'Amine'
shot 5-arabic

if adb logcat -d | grep -E 'FATAL EXCEPTION|ReactNativeJS.*(Error|Exception)'; then
  echo 'The app reported errors.' >&2
  exit 1
fi
echo 'The app starts, connects, signs in, stays signed in and speaks Arabic.'
