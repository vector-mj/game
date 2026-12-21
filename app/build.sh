#!/bin/sh
# Builds the apps from the site into app/build/release.
#   sh app/build.sh apk       Android. Needs the Android SDK, and KEYSTORE and KEY_PASS to sign.
#   sh app/build.sh desktop   A .deb on Linux, a zip with GameTable.exe on Windows. Needs JDK 17 or newer.
# One APK runs on every phone, ARM or x86: the app has no native code.
set -e
cd "$(dirname "$0")/.."
OUT=app/build N=$(git rev-list --count HEAD)
rm -rf $OUT && mkdir -p $OUT/release $OUT/classes $OUT/site
cp -r index.html lan.json js vendor assets $OUT/site/
case "$1" in
apk)
  SDK=${ANDROID_HOME:-$HOME/Android/Sdk}
  BT=$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)
  JAR=$(ls -d "$SDK"/platforms/android-* | sort -V | tail -1)/android.jar
  mkdir $OUT/assets && mv $OUT/site $OUT/assets/
  "$BT/aapt2" compile --dir app/res -o $OUT/res.zip
  "$BT/aapt2" link -I "$JAR" --manifest app/AndroidManifest.xml -A $OUT/assets -o $OUT/app.apk $OUT/res.zip \
    --min-sdk-version 24 --target-sdk-version 34 --version-code "$N" --version-name "1.$N"
  javac --release 8 -Xlint:-options -cp "$JAR" -d $OUT/classes app/Lan.java app/MainActivity.java
  "$BT/d8" --release --min-api 24 --lib "$JAR" --output $OUT $(find $OUT/classes -name '*.class')
  (cd $OUT && "$BT/aapt" add -v app.apk classes.dex > /dev/null)
  "$BT/zipalign" -f -p 4 $OUT/app.apk $OUT/aligned.apk
  "$BT/apksigner" sign --v4-signing-enabled false --ks "$KEYSTORE" --ks-pass env:KEY_PASS --out $OUT/release/GameTable.apk $OUT/aligned.apk
  ;;
desktop)
  javac --release 8 -Xlint:-options -d $OUT/classes app/Lan.java
  mv $OUT/site $OUT/classes/
  mkdir $OUT/jar && jar --create --file $OUT/jar/game-table.jar --main-class io.github.vectormj.game.Lan -C $OUT/classes .
  set -- --name GameTable --app-version "1.$N" --input $OUT/jar --main-jar game-table.jar --add-modules java.base --dest $OUT
  case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*)
    jpackage --type app-image --win-console "$@" # a console window: closing it stops the game
    jar --create --no-manifest --file $OUT/release/GameTable-windows.zip -C $OUT GameTable ;;
  *)
    jpackage --type deb --linux-shortcut --linux-menu-group Game --linux-app-category games "$@"
    mv $OUT/*.deb $OUT/release/GameTable-linux.deb ;;
  esac
  ;;
*) echo "usage: sh app/build.sh apk|desktop"; exit 1 ;;
esac
ls -l $OUT/release
