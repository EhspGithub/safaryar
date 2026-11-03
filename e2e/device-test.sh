#!/usr/bin/env bash
# روی شبیه‌ساز: اول APK نهایی امضاشده نصب و اجرا می‌شود، بعد نسخهٔ debug برای کنترل WebView از راه DevTools.
set -u
mkdir -p device-out
PKG=com.safaryar.app
RELEASE=$(ls apk/*.apk | head -1)
adb install -r "$RELEASE" || exit 1
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 12
adb shell pidof $PKG || { adb logcat -d | tail -200 > device-out/logcat.txt; echo "APK اجرا نشد"; exit 1; }
adb exec-out screencap -p > device-out/release-launch.png
adb uninstall $PKG
adb install -r apk-debug/app-debug.apk || exit 1
node e2e/device-test.mjs; CODE=$?
adb logcat -d | grep -E "Capacitor|chromium|AndroidRuntime" | tail -300 > device-out/logcat.txt
exit $CODE
