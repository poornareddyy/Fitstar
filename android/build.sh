#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_JAR:?Set ANDROID_JAR to the Android 35 android.jar}"
: "${ANDROID_BUILD_TOOLS:?Set ANDROID_BUILD_TOOLS to the Android SDK build-tools directory}"
: "${FITSTAR_KEYSTORE:?Set FITSTAR_KEYSTORE to a signing keystore}"
: "${FITSTAR_KEY_PASSWORD_FILE:?Set FITSTAR_KEY_PASSWORD_FILE to its password file}"
output="${1:-$PWD/FITSTAR.apk}"
[[ "$output" = /* ]] || output="$PWD/$output"
work=$(mktemp -d "$PWD/android/.build.XXXXXX")
trap 'python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
mkdir -p "$work/classes" "$work/dex" "$work/assets/web"
test -f out/index.html
test -f out/catalog.json
cp -a out/. "$work/assets/web/"
"$ANDROID_BUILD_TOOLS/aapt2" compile --dir android/res -o "$work/resources.zip"
"$ANDROID_BUILD_TOOLS/aapt2" link -I "$ANDROID_JAR" --manifest android/AndroidManifest.xml \
  -A "$work/assets" -R "$work/resources.zip" -o "$work/unsigned.apk"
javac --release 8 -classpath "$ANDROID_JAR" -d "$work/classes" android/src/app/fitstar/mobile/MainActivity.java
jar --create --file "$work/classes.jar" -C "$work/classes" .
"$ANDROID_BUILD_TOOLS/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$work/dex" "$work/classes.jar"
zip -q -j "$work/unsigned.apk" "$work/dex/classes.dex"
"$ANDROID_BUILD_TOOLS/zipalign" -f 4 "$work/unsigned.apk" "$work/aligned.apk"
"$ANDROID_BUILD_TOOLS/apksigner" sign --ks "$FITSTAR_KEYSTORE" --ks-key-alias fitstar \
  --ks-pass "file:$FITSTAR_KEY_PASSWORD_FILE" --out "$output" "$work/aligned.apk"
"$ANDROID_BUILD_TOOLS/apksigner" verify --verbose "$output"
