#!/bin/sh
# The template's tests on an Android emulator, as CI's android job does on
# GitHub: the AVD ANDROID_AVD headless, reasonrd with this driver, the
# runtime's app built for the emulator, Appium (reasonrd mobile install),
# then reasonrd test --driver mobile. A release runs it in its acceptance
# stage when the runtime, the app or the driver changed; reasonr and
# reasonr-build come from PATH (the release's own).
set -eu
: "${ANDROID_HOME:=/opt/homebrew/share/android-commandlinetools}"
: "${JAVA_HOME:=$(/usr/libexec/java_home -v 21 2>/dev/null || echo /opt/homebrew/opt/openjdk@21)}"
: "${ANDROID_AVD:=reasonr-pixel}"
export ANDROID_HOME JAVA_HOME
PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$JAVA_HOME/bin:$PATH"
tmp=$(mktemp -d)
cleanup() {
	adb -e emu kill >/dev/null 2>&1 || true
	chmod -R u+w "$tmp" 2>/dev/null; rm -rf "$tmp"
}
trap cleanup EXIT
emulator -avd "$ANDROID_AVD" -no-window -no-audio -no-snapshot-save -no-boot-anim >"$tmp/emulator.log" 2>&1 &
reasonr-build -f .github/reasonrd.yaml -replace github.com/reasonr-lang/reasonr-mobile/driver="$PWD/driver" -o "$tmp/reasonrd"
reasonr new --no-git "$tmp/demo"
npm ci --no-audit --no-fund
(cd app && node ../packages/mobile/bin/reasonr-mobile.mjs build --platform android)
"$tmp/reasonrd" mobile install
adb wait-for-device
until [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; do sleep 2; done
"$tmp/reasonrd" test --driver mobile --app app/build/app.apk --scheme reasonr --artifacts "$tmp/shots" "$tmp/demo/model/src"
