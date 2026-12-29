#!/usr/bin/env bash
# Baut die Android-App (Debug-APK) aus dem aktuellen Stand.
# Erwartet Java 21 und das Android SDK, standardmäßig unter ~/Android (siehe README).
set -euo pipefail
cd "$(dirname "$0")/.."
export JAVA_HOME="${JAVA_HOME:-$HOME/Android/jdk}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
npm run build
npx cap sync android
(cd android && ./gradlew assembleDebug --console=plain -q)
mkdir -p release
cp android/app/build/outputs/apk/debug/app-debug.apk release/Kompass.apk
echo "Fertig: release/Kompass.apk"
