# ساخت و انتشار نسخهٔ جدید

## با Claude

کافی است بگویید:

> تغییرات را اعمال کن، تست‌ها را اجرا کن، اگر موفق بود به GitHub پوش کن و APK جدید سفریار را بساز و تحویل بده.

مراحل این کار در `CLAUDE.md` نوشته شده است.

## ساخت خودکار

هر Push به شاخهٔ `main` در GitHub Actions این مراحل را اجرا می‌کند:

1. نصب وابستگی‌ها و اجرای تست‌ها
2. ساخت وب و همگام‌سازی پروژهٔ اندروید
3. ساخت APK امضاشده و بررسی امضا
4. ذخیرهٔ APK به‌عنوان Artifact با نام `Safaryar-Android-vX.Y.Z`
5. نصب روی شبیه‌ساز اندروید و آزمون ماندگاری داده و PDF

**دریافت فایل:** مخزن ← Actions ← آخرین اجرا ← Artifacts ← `Safaryar-Android-vX.Y.Z`.

## انتشار نسخهٔ شماره‌دار

1. شمارهٔ `version` را در `package.json` بالا ببرید.
2. برچسب بزنید: `git tag v1.1.0 && git push origin main --tags`
3. APK در بخش Releases مخزن قرار می‌گیرد.

`versionName` از `package.json` و `versionCode` از شمارهٔ اجرای Actions می‌آید، پس هر ساخت جدید روی نسخهٔ قبلی نصب می‌شود.

## کلید امضا

برای نصب به‌روزرسانی روی نسخهٔ قبلی، همهٔ نسخه‌ها باید با یک کلید امضا شوند. کلید در مخزن نیست و فقط در Secret با نام `SAFARYAR_SIGNING` قرار دارد. اگر این Secret نباشد، Actions یک APK آزمایشی با نام `Safaryar-Android-TEST` می‌سازد که نسخهٔ بعدی روی آن نصب نمی‌شود.

**یک نسخه از فایل کلید و گذرواژه را جای امنی نگه دارید.** با گم‌شدن کلید، نسخهٔ جدید فقط پس از حذف نسخهٔ قبلی نصب می‌شود و اطلاعات داخل برنامه پاک می‌شود.

مقدار Secret، base64 سه خط است: alias، گذرواژه و base64 فایل کلید.

```bash
printf '%s\n%s\n%s\n' safaryar 'PASSWORD' "$(base64 -w0 safaryar-release.keystore)" | base64 -w0
```

## ساخت دستی روی رایانه

به Android Studio یا Android SDK و JDK 21 نیاز دارد:

```bash
npm ci --legacy-peer-deps
npm run sync
cd android && ./gradlew assembleDebug
# خروجی: android/app/build/outputs/apk/debug/app-debug.apk
```

## نصب روی گوشی

فایل APK را به گوشی بفرستید، بازش کنید و در صورت درخواست، «نصب از این منبع» را اجازه دهید. برنامه به اندروید ۷ یا بالاتر و WebView به‌روز نیاز دارد. فایل‌های PDF در پوشهٔ `Documents/Safaryar` ذخیره می‌شوند.
