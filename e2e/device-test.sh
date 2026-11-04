#!/usr/bin/env bash
# روی شبیه‌ساز: اول APK نهایی امضاشده نصب و اجرا می‌شود، بعد نسخهٔ debug برای کنترل WebView از راه DevTools.
# خطای زیرساخت شبیه‌ساز (device offline) از خطای برنامه جدا گزارش می‌شود.
set -u
mkdir -p device-out
PKG=com.safaryar.app

ready() {
  adb reconnect offline >/dev/null 2>&1
  timeout 120 adb wait-for-device || { echo "::error::شبیه‌ساز در دسترس نیست (خطای زیرساخت، نه برنامه)"; exit 2; }
  until [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; do sleep 3; done
}
diagnose() {
  adb logcat -d > device-out/logcat-full.txt 2>/dev/null
  grep -E "AndroidRuntime|FATAL|Fatal signal|Render process|chromium.*(crash|gone)|lowmemorykiller|ANR in" device-out/logcat-full.txt | tail -60
}

sleep 20   # فرصت برای آرام شدن سیستم پس از بوت
ready
RELEASE=$(ls apk/*.apk | head -1)
adb install -r "$RELEASE" || exit 1
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 12
ready
adb shell pidof $PKG || { diagnose; echo "::error::APK نهایی اجرا نشد"; exit 1; }
echo "✓ APK امضاشده نصب و اجرا شد"
adb exec-out screencap -p > device-out/release-launch.png
adb uninstall $PKG
adb install -r apk-debug/app-debug.apk || exit 1
node e2e/device-test.mjs; CODE=$?
[ $CODE -ne 0 ] && diagnose
exit $CODE
