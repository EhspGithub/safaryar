# سفریار

اپلیکیشن اندروید مدیریت سفر گروهی: افراد، وسایل، هزینه‌ها، سهم هر نفر و تسویه‌حساب. فارسی، راست‌چین و کاملاً آفلاین.

## اجرا و تست

```bash
npm ci --legacy-peer-deps
npm run dev      # اجرا در مرورگر
npm test         # تست‌های مالی، ذخیره‌سازی و خروجی‌ها
npm run build && npm run e2e   # آزمون سراسری رابط با Playwright
```

## ساختار

- `src/core/finance.js`: هستهٔ مالی مستقل از رابط کاربری
- `src/core/model.js`: مدل داده و اعتبارسنجی عملیات
- `src/core/storage.js`: ذخیرهٔ پایدار با نوشتن مرحله‌ای و نسخهٔ پشتیبان
- `src/report/`: گزارش مشترک، خروجی HTML و PDF
- `src/ui/`: رابط کاربری (Preact)
- `android/`: پروژهٔ Capacitor
- `.github/workflows/android.yml`: تست، ساخت APK و آزمون روی شبیه‌ساز

ساخت و انتشار نسخه‌ها: [docs/RELEASE.md](docs/RELEASE.md)  
قواعد محاسبات: [docs/FINANCE.md](docs/FINANCE.md)
