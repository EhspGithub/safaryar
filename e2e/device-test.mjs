// اجرای واقعی روی WebView اندروید از طریق پروتکل DevTools.
import { execSync } from 'child_process';
import { chromium } from 'playwright-core';
import fs from 'fs';

const PKG = 'com.safaryar.app';
const OUT = 'device-out';
const adb = (c) => execSync(`adb ${c}`, { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const screencap = (n) => fs.writeFileSync(`${OUT}/${n}.png`, execSync('adb exec-out screencap -p', { maxBuffer: 3e7 }));

async function launch() {
  adb(`shell monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`);
  await sleep(9000);
  const pid = adb(`shell pidof ${PKG}`);
  adb('forward --remove-all');
  adb(`forward tcp:9222 localabstract:webview_devtools_remote_${pid}`);
  await sleep(1000);
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('localhost'));
  if (!page) throw new Error('صفحهٔ برنامه پیدا نشد');
  return { browser, page };
}
const ok = (m) => console.log('✓', m);

let { browser, page } = await launch();
const native = await page.evaluate(() => window.Capacitor?.isNativePlatform?.());
if (!native) throw new Error('پل بومی فعال نیست');
ok('برنامه روی اندروید با پل بومی بالا آمد');
const ua = await page.evaluate(() => navigator.userAgent);
console.log(ua);
await page.getByRole('button', { name: 'ایجاد اولین سفر' }).waitFor({ timeout: 15000 });
screencap('01-first-run');
const insets = await page.evaluate(() => {
  const r = (s) => document.querySelector(s).getBoundingClientRect();
  return { top: r('.topbar h1').top, tabBottom: r('.tabbar').bottom, h: innerHeight, w: document.documentElement.scrollWidth - innerWidth };
});
console.log('layout', JSON.stringify(insets));
if (insets.w > 0) throw new Error('اسکرول افقی');

// ساخت داده با عملیات واقعی و نوشتن در فایل
await page.getByRole('button', { name: 'بیشتر', exact: true }).click();
await page.getByRole('button', { name: /تنظیمات/ }).click();
await page.getByRole('button', { name: 'ساختن سفر نمونه' }).click();
await page.getByText('۱٬۶۰۰٬۰۰۰ تومان').first().waitFor();
screencap('02-trip');
await sleep(1500);
ok('سفر نمونه ثبت شد');

// گزارش و PDF واقعی در حافظهٔ گوشی
await page.getByRole('button', { name: 'گزارش', exact: true }).last().click();
await page.locator('[data-act=pdf]').waitFor();
screencap('03-report');
await page.locator('[data-act=pdf]').click();
await page.getByText('Documents/Safaryar').waitFor({ timeout: 20000 });
await sleep(800);
const files = adb('shell ls /storage/emulated/0/Documents/Safaryar/');
console.log(files);
const name = files.split('\n').find((f) => f.endsWith('.pdf'));
if (!name) throw new Error('PDF در حافظه پیدا نشد');
adb(`pull "/storage/emulated/0/Documents/Safaryar/${name}" ${OUT}/report.pdf`);
if (fs.readFileSync(`${OUT}/report.pdf`).subarray(0, 5).toString() !== '%PDF-') throw new Error('فایل PDF نامعتبر است');
ok('PDF در Documents/Safaryar ذخیره شد');
screencap('04-pdf-saved');

// بازکردن کامل برنامه و بررسی ماندگاری
await browser.close();
adb(`shell am force-stop ${PKG}`);
await sleep(1500);
({ browser, page } = await launch());
await page.getByText('سفر نمونه مریوان').first().waitFor({ timeout: 15000 });
await page.getByRole('button', { name: 'گزارش', exact: true }).last().click();
await page.getByText('۱٬۶۰۰٬۰۰۰ تومان').first().waitFor();
screencap('05-after-restart');
ok('داده پس از بستن کامل برنامه ماند');

// دکمهٔ بازگشت گوشی
adb('shell input keyevent 4');
await sleep(1000);
await page.getByText('سفر نمونه مریوان').first().waitFor();
const stillAlive = adb(`shell pidof ${PKG}`);
if (!stillAlive) throw new Error('دکمهٔ بازگشت برنامه را بست');
ok('دکمهٔ بازگشت به داشبورد برگشت');

// صفحه‌کلید: فرم هزینه باید بالای صفحه‌کلید دیده شود
await page.getByRole('button', { name: 'ثبت هزینه' }).first().click();
await page.locator('[name=title]').click();
await sleep(2000);
screencap('06-keyboard');
await browser.close();
console.log('آزمون دستگاه موفق بود');
process.exit(0);
