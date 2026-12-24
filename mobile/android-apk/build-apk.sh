#!/usr/bin/env bash
# Construit l'APK Android Valley School sans Android Studio.
# Prérequis (Ubuntu/Debian) : sudo apt install android-sdk-platform-23 aapt apksigner zipalign dalvik-exchange default-jdk
# Adresse du serveur : modifiez assets/server.txt (ou dans l'app : page hors ligne → Adresse du serveur).
set -euo pipefail
cd "$(dirname "$0")"
SDK_JAR=${SDK_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
VERSION_CODE=${VERSION_CODE:-1}
VERSION_NAME=${VERSION_NAME:-1.0}
KS=${KEYSTORE:-keystore/valleyschool.jks}
KS_PASS=${KEYSTORE_PASS:-valleyschool}
rm -rf build && mkdir -p build/gen build/obj
aapt package -f -m -J build/gen -M AndroidManifest.xml -S res -A assets -I "$SDK_JAR" \
  --min-sdk-version 23 --target-sdk-version 34 --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  -F build/app.unaligned.apk
javac --release 8 -nowarn -classpath "$SDK_JAR" -d build/obj $(find src build/gen -name '*.java') 2>&1 | grep -v "^warning\|^Note" || true
dalvik-exchange --dex --output=build/classes.dex build/obj
(cd build && aapt add app.unaligned.apk classes.dex >/dev/null)
zipalign -f 4 build/app.unaligned.apk build/app.aligned.apk
if [ ! -f "$KS" ]; then
  mkdir -p "$(dirname "$KS")"
  keytool -genkeypair -keystore "$KS" -storepass "$KS_PASS" -keypass "$KS_PASS" -alias valleyschool \
    -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Valley School, O=Groupe Scolaire La Vallee, C=MA" >/dev/null 2>&1
fi
apksigner sign --ks "$KS" --ks-pass "pass:$KS_PASS" --ks-key-alias valleyschool --out "ValleySchool-v$VERSION_NAME.apk" build/app.aligned.apk
apksigner verify "ValleySchool-v$VERSION_NAME.apk" && echo "✅ APK : $(pwd)/ValleySchool-v$VERSION_NAME.apk"
