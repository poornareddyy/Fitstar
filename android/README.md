# Build FITSTAR for Android

The APK bundles the Next.js static export and food catalogue. It supports Android 8.0 and newer. Use a current Android System WebView for modern browser features. The Android release stores each diary locally in its app data.

## Requirements

- Node.js 22 or 24 with npm
- JDK 17 or 21 with `javac`, `jar` and `keytool`
- Android SDK Platform 35 and Android SDK Build Tools 35.0.0
- Bash, Python 3 and the `zip` command

Build with the public Supabase variables unset for the offline version.

```sh
npm ci
npm run build
export ANDROID_JAR="$ANDROID_HOME/platforms/android-35/android.jar"
export ANDROID_BUILD_TOOLS="$ANDROID_HOME/build-tools/35.0.0"
export FITSTAR_KEYSTORE=/secure/path/fitstar.p12
export FITSTAR_KEY_PASSWORD_FILE=/secure/path/fitstar-password
android/build.sh "$PWD/FITSTAR.apk"
```

The PKCS#12 keystore must contain a signing key with alias `fitstar`. For your first build, generate a key with `keytool -genkeypair -storetype PKCS12 -alias fitstar -keyalg RSA -keysize 3072 -validity 10000 -keystore /secure/path/fitstar.p12`. Store its password in the configured password file and restrict access to both files. Use the same signing key and a higher version code in `AndroidManifest.xml` for future updates to installations signed by that key.

The script verifies APK signatures with Android SDK `apksigner`. On a connected device with developer options and USB debugging enabled, use `adb install -r FITSTAR.apk` to smoke-test the build. Check onboarding, search, meal logging and reopening the app in airplane mode.
