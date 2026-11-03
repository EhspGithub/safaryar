# سفریار

اپ اندروید Capacitor + Preact. مبالغ عدد صحیح تومان؛ منطق مالی فقط در `src/core/finance.js`.

## گردش کار انتشار

وقتی کاربر انتشار خواست:

1. `npm test`، سپس `npm run build && npm run e2e`. با شکست هر کدام متوقف شو و گزارش بده.
2. در صورت تغییر کاربری، `version` در `package.json` را بالا ببر.
3. commit و push به `main`؛ موفقیت را فقط از خروجی واقعی git اعلام کن.
4. اجرای Actions را با `gh api repos/EhspGithub/safaryar/actions/runs` دنبال کن.
5. Artifact با نام `Safaryar-Android-vX.Y.Z` را دانلود کن و فایل را به کاربر تحویل بده؛ وضعیت job `device-test` را هم بگو.

تغییر بدون درخواست انتشار: اول فایل پیش‌نمایش `dist/index.html` را برای بررسی بفرست و پوش نکن.

کلید امضا و گذرواژه‌ها هرگز وارد مخزن نشوند.
