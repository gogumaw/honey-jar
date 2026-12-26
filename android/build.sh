#!/bin/bash
# Needs: aapt apksigner zipalign dalvik-exchange libandroid-23-java and a JDK (all in Ubuntu).
# Keep the package name and internal ids as they are: changing them cuts existing installs off from their saved data.
# Usage: KEYSTORE=path KEYPASS=password android/build.sh out.apk
set -euo pipefail
cd "$(dirname "$0")"; OUT=$(realpath -m "$1"); JAR=/usr/lib/android-sdk/platforms/android-23/android.jar; B=$(mktemp -d); trap 'rm -rf "$B"' EXIT
mkdir -p "$B/classes" "$B/assets"
cp ../{index.html,app.js,core.js,visuals.js,body.js,clean.js,map.js,questions.js,style.css,manifest.webmanifest,icon-180.png,icon-192.png,icon-512.png} "$B/assets/"
mkdir "$B/assets/fonts"; cp ../fonts/* "$B/assets/fonts/"
aapt package -f -M AndroidManifest.xml -S res -A "$B/assets" -I "$JAR" -F "$B/a.apk"
javac -nowarn --release 8 -cp "$JAR" -d "$B/classes" $(find src -name '*.java')
dalvik-exchange --dex --min-sdk-version=26 --output="$B/classes.dex" "$B/classes"
(cd "$B" && aapt add a.apk classes.dex >/dev/null)
zipalign -f 4 "$B/a.apk" "$B/b.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --out "$OUT" "$B/b.apk"
rm -f "$OUT.idsig"; apksigner verify --verbose "$OUT"
