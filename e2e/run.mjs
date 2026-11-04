// آزمون سراسری رابط کاربری روی فایل ساخته‌شده؛ سناریوی مرجع مریوان را با لمس واقعی طی می‌کند.
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import path from 'path';
import fs from 'fs';
const OUT = process.env.E2E_OUT || 'e2e/out';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'fa-IR', acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('file://' + path.resolve('dist/index.html'));
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
const btn = (t, exact = true) => page.getByRole('button', { name: t, exact });
const tap = async (t, exact = true) => { await page.waitForTimeout(380); await btn(t, exact).last().click(); };
const see = async (t) => { await page.getByText(t, { exact: false }).first().waitFor({ timeout: 3000 }); };
const noOverflow = async (where) => {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (o > 0) throw new Error(`اسکرول افقی در ${where}: ${o}px`);
};
let passed = 0;
const ok = (m) => { passed++; console.log('✓', m); };

await see('ایجاد اولین سفر'); await shot('01-first-run'); ok('داشبورد خالی با راهنما');

// افراد
await tap('بیشتر'); await btn('افراد', false).first().click();
await tap('ثبت اولین فرد');
await tap('ثبت فرد'); await see('نام را وارد کنید'); ok('اعتبارسنجی فرم فرد');
await shot('02-person-error');
const addPerson = async (a, b) => {
  await page.fill('[name=firstName]', a); await page.fill('[name=lastName]', b);
  await tap('ثبت فرد'); await page.locator('.sheet').waitFor({ state: 'detached' });
};
await addPerson('علی', 'حسن‌پور');
for (const [a, b] of [['رضا', 'احمدی'], ['محسن', 'محمدی']]) { await page.locator('.fab').click(); await addPerson(a, b); }
await page.locator('.fab').click();
await page.fill('[name=firstName]', 'علي'); await page.fill('[name=lastName]', 'حسن‌پور'); await tap('ثبت فرد');
await see('این نام قبلاً ثبت شده است'); ok('هشدار نام تکراری'); await tap('انصراف'); await page.locator('.sheet .icon-btn').click();
await shot('03-people');

// سفر
await tap('سفرها'); await tap('ایجاد اولین سفر');
await page.fill('[name=tripName]', 'سفر مریوان'); await page.fill('[name=destination]', 'مریوان، زریبار');
await page.locator('.date-btn').nth(1).click(); await page.locator('.overlay').last().waitFor();
await shot('04-datepicker'); await tap('امروز');
await shot('05-trip-form'); await tap('ساختن سفر');
await see('جزئیات سفر');
await page.getByRole('tab', { name: 'افراد' }).click(); await tap('افزودن فرد', false);
for (const n of ['علی حسن‌پور', 'رضا احمدی', 'محسن محمدی']) await page.getByRole('checkbox', { name: n }).click();
await shot('06-participants'); await tap('افزودن ۳ نفر', false); await see('۳ سهم'); ok('افزودن شرکت‌کنندگان و مجموع سهم');
await shot('07-trip-people');

// وسایل
await page.getByRole('tab', { name: 'وسایل' }).click(); await tap('افزودن وسیله', false);
await page.getByRole('checkbox', { name: /چادر/ }).click(); await page.getByRole('checkbox', { name: /پاوربانک/ }).click();
await tap('افزودن ۲ وسیله', false); await page.getByRole('checkbox', { name: 'چادر' }).click();
await see('۱ از ۲ وسیله تهیه شده'); await shot('08-trip-items'); ok('وسایل سفر و وضعیت تهیه');

// هزینه‌ها
await page.getByRole('tab', { name: 'هزینه‌ها' }).click();
await tap('ثبت هزینه', false);
await tap('ثبت و هزینه بعدی'); await see('عنوان هزینه را وارد کنید'); ok('خطای عنوان خالی');
const expense = async (title, amount, payer, ids) => {
  await page.fill('[name=title]', title);
  await page.fill('[name=amount]', amount);
  await page.locator(`[data-payer="${payer}"]`).click();
  if (ids) { await page.getByRole('radio', { name: 'افراد مشخص' }).click(); for (const n of ids) await page.locator('.ben-list').getByRole('checkbox', { name: n }).click(); }
};
await expense('شام', '۹۰۰۰۰۰', 'علی');
await see('۳۰۰٬۰۰۰'); await page.locator('.sheet-body').evaluate((e) => e.scrollTo(0, 260)); await shot('09-expense-form');
// لمس دوباره نباید دو هزینه بسازد
await page.waitForTimeout(380); await btn('ثبت و هزینه بعدی').dblclick();
await see('هزینه ثبت شد');
if (await page.inputValue('[name=title]') !== '' || await page.inputValue('[name=amount]') !== '') throw new Error('عنوان و مبلغ به هزینه بعدی منتقل شد');
ok('فرم برای هزینه بعدی پاک شد');
await page.waitForTimeout(550);
await expense('قایق', '400000', 'رضا', ['علی حسن‌پور', 'رضا احمدی']); await tap('ثبت و هزینه بعدی'); await page.waitForTimeout(550);
await page.fill('[name=title]', 'سوخت');
await page.getByRole('radio', { name: 'افراد مشخص' }).click();
await tap('ثبت و هزینه بعدی'); await see('مبلغ باید'); await page.fill('[name=amount]', '300000');
await tap('ثبت و هزینه بعدی'); await see('دست‌کم یک نفر'); ok('خطای مبلغ نامعتبر و افراد خالی');
await page.locator('[data-payer="محسن"]').click();
for (const n of ['رضا احمدی', 'محسن محمدی']) await page.locator('.ben-list').getByRole('checkbox', { name: n }).click();
await tap('ثبت و بستن'); await page.locator('.sheet').waitFor({ state: 'detached' });
const n = await page.locator('.exp').count(); if (n !== 3) throw new Error(`انتظار ۳ هزینه، ${n}`); ok('لمس دوباره هزینهٔ تکراری نساخت');
await see('۱٬۶۰۰٬۰۰۰ تومان'); await shot('10-trip-expenses'); await noOverflow('سفر');

// تسویه
await page.getByRole('tab', { name: 'تسویه' }).click();
const bal = await page.locator('.person-bal').allInnerTexts();
const balText = bal.join(' ').replace(/\s+/g, ' ');
for (const t of ['طلب ۴۰۰٬۰۰۰', 'بدهی ۲۵۰٬۰۰۰', 'بدهی ۱۵۰٬۰۰۰']) if (!balText.includes(t)) throw new Error('تراز نادرست: ' + balText);
if (await page.getByText('چه کسی به چه کسی').count()) throw new Error('جدول حذف‌شده هنوز هست');
ok('نتیجهٔ مرجع در جدول سهم افراد'); await shot('11-settle');
await page.waitForTimeout(380); await btn('ثبت پرداخت', false).first().click();
await page.selectOption('[name=fromId]', { label: 'رضا احمدی' }); await page.selectOption('[name=toId]', { label: 'علی حسن‌پور' });
await page.fill('[name=payAmount]', '100000'); await shot('12-payment'); await tap('ثبت پرداخت');
await page.locator('.sheet').waitFor({ state: 'detached' });
const after = (await page.locator('.person-bal').allInnerTexts()).join(' ').replace(/\s+/g, ' ');
if (!after.includes('طلب ۳۰۰٬۰۰۰') || !after.includes('بدهی ۱۵۰٬۰۰۰')) throw new Error('پرداخت مانده را به‌روز نکرد: ' + after);
ok('پرداخت جزئی مانده را به‌روز کرد'); await page.locator('.main').evaluate((e) => e.scrollTo(0, 240)); await shot('13-partial');

// ماندگاری
await page.reload(); await see('سفر مریوان');
await shot('14-dashboard'); ok('ماندگاری پس از اجرای مجدد'); await noOverflow('داشبورد');

// گزارش
await tap('گزارش'); await see('۱٬۶۰۰٬۰۰۰ تومان'); await see('۱۰۰٬۰۰۰'); await shot('15-report');
await page.locator('.main').evaluate((e) => e.scrollTo(0, 500)); await shot('16-report-2'); await noOverflow('گزارش');
const [pdf] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act=pdf]').click()]);
await pdf.saveAs(`${OUT}/report.pdf`); ok(`PDF دانلود شد: ${pdf.suggestedFilename()}`);
const [html] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act=html]').click()]);
await html.saveAs(`${OUT}/report.html`);
const hp = await ctx.newPage(); await hp.goto('file://' + path.resolve(`${OUT}/report.html`)); await hp.screenshot({ path: `${OUT}/17-html-report.png`, fullPage: true }); await hp.close(); ok('گزارش HTML باز شد');

// لغو هزینه
await tap('هزینه‌ها'); await page.locator('.exp', { hasText: 'سوخت' }).click(); await shot('18-expense-view');
await tap('لغو هزینه'); await shot('19-confirm'); await page.locator('.dialog .btn.danger').click(); await see('هزینه لغو شد');
await page.locator('.sheet .icon-btn').click(); await see('۱٬۳۰۰٬۰۰۰ تومان'); ok('لغو هزینه فوراً در جمع اثر کرد');
await shot('20-expenses');
await tap('بیشتر'); await btn('تنظیمات', false).click(); await shot('21-settings');

// پشتیبان: دریافت، پاک‌سازی، بازیابی
const [bk] = await Promise.all([page.waitForEvent('download'), btn('ذخیره پشتیبان').click()]);
await bk.saveAs(`${OUT}/backup.json`);
await page.evaluate(() => localStorage.clear()); await page.reload(); await see('ایجاد اولین سفر');
await tap('بیشتر'); await btn('تنظیمات', false).click();
await page.setInputFiles('[data-restore]', `${OUT}/backup.json`); await see('اطلاعات فعلی جایگزین شود'); await page.locator('.dialog .btn.danger').click();
await see('سفر مریوان'); ok('پشتیبان و بازیابی');

// سفر پیش‌فرض و حذف سفر
await tap('بیشتر'); await btn('تنظیمات', false).click();
await page.waitForTimeout(400); await btn('ساختن سفر نمونه').click(); await see('سفر نمونه ساخته شد');
await page.getByRole('button', { name: /وضعیت|در حال انجام/ }).first().click(); await page.waitForTimeout(200);
await tap('خانه');
if (!(await page.locator('.ticket.big').innerText()).includes('سفر نمونه مریوان')) throw new Error('سفر در جریان پیش‌فرض خانه نیست');
await tap('هزینه‌ها');
if (await page.getByLabel('فیلتر سفر').evaluate((e) => e.selectedOptions[0].text) !== 'سفر نمونه مریوان') throw new Error('فیلتر هزینه روی سفر در جریان نیست');
await tap('گزارش');
if (await page.locator('[name=reportTrip]').evaluate((e) => e.selectedOptions[0].text) !== 'سفر نمونه مریوان') throw new Error('فیلتر گزارش روی سفر در جریان نیست');
ok('سفر در جریان پیش‌فرض خانه، هزینه و گزارش است');
await tap('خانه'); await page.locator('.ticket.big').click();
await page.locator('.del-trip').click(); await see('حذف همیشگی سفر'); await page.locator('.main').evaluate((e) => e.scrollTo(0, 9999)); await shot('22-delete-trip');
await page.locator('.dialog .btn.danger').click(); await see('سفر حذف شد');
if ((await page.locator('.ticket.big').innerText()).includes('سفر نمونه مریوان')) throw new Error('سفر حذف نشد');
ok('حذف سفر با تأیید');

// کارت مادر: دو واریز، یک هزینه از کارت، یک هزینه از کارت شخصی
await tap('سفرها'); await page.locator('.fab').click();
await page.fill('[name=tripName]', 'سفر با کارت مادر'); await page.fill('[name=destination]', 'کردستان'); await tap('ساختن سفر');
await page.getByRole('tab', { name: 'افراد' }).click(); await tap('افزودن فرد', false);
for (const n of ['علی حسن‌پور', 'رضا احمدی', 'محسن محمدی']) await page.getByRole('checkbox', { name: n }).click();
await tap('افزودن ۳ نفر', false); await page.locator('.sheet').waitFor({ state: 'detached' });
await page.getByRole('tab', { name: 'کارت' }).click();
const deposit = async (who, amt) => {
  await page.waitForTimeout(400); await page.locator('[data-act=deposit]').click();
  await page.selectOption('[name=fromId]', { label: who }); await page.fill('[name=payAmount]', amt);
  await tap('ثبت واریز'); await page.locator('.sheet').waitFor({ state: 'detached' });
};
await deposit('علی حسن‌پور', '600000'); await deposit('رضا احمدی', '300000');
if (!(await page.locator('[data-fund-balance]').innerText()).includes('۹۰۰٬۰۰۰')) throw new Error('موجودی کارت نادرست');
await shot('23-fund'); ok('واریز به کارت و موجودی');
await page.waitForTimeout(400); await btn('ثبت هزینه', false).first().click();
await page.fill('[name=title]', 'اقامت'); await page.fill('[name=amount]', '600000'); await page.locator('[data-payer=fund]').click();
await tap('ثبت و هزینه بعدی'); await see('هزینه ثبت شد'); await page.waitForTimeout(400);
await page.fill('[name=title]', 'شام'); await page.fill('[name=amount]', '300000'); await page.locator('[data-payer="محسن"]').click();
await tap('ثبت و بستن'); await page.locator('.sheet').waitFor({ state: 'detached' });
await page.reload(); await see('سفر با کارت مادر');
await tap('گزارش'); await page.selectOption('[name=reportTrip]', { label: 'سفر با کارت مادر' });
const fundBal = (await page.locator('.person-bal').allInnerTexts()).join(' | ').replace(/\s+/g, ' ');
for (const t of ['علی حسن‌پور ۳۰۰٬۰۰۰ ۰ ۶۰۰٬۰۰۰ طلب ۳۰۰٬۰۰۰', 'رضا احمدی ۳۰۰٬۰۰۰ ۰ ۳۰۰٬۰۰۰ تسویه', 'محسن محمدی ۳۰۰٬۰۰۰ ۳۰۰٬۰۰۰ ۰ تسویه']) if (!fundBal.includes(t)) throw new Error('مانده با کارت نادرست: ' + fundBal);
if (!(await page.locator('[data-fund-balance]').innerText()).includes('۳۰۰٬۰۰۰')) throw new Error('موجودی پس از هزینه نادرست');
ok('واریز از سهم کم شد و پس از اجرای مجدد ماند');
await page.locator('.share-table').scrollIntoViewIfNeeded(); await shot('24-fund-report'); await noOverflow('گزارش کارت');
const [fpdf] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act=pdf]').click()]);
await fpdf.saveAs(`${OUT}/fund-report.pdf`); ok('PDF سفر با کارت');

for (const w of [320, 412]) { await page.setViewportSize({ width: w, height: 760 }); await noOverflow(`${w}px`); }
if (errors.length) throw new Error('خطای کنسول: ' + errors.join('\n'));
ok('بدون خطای کنسول');
await browser.close();
console.log(`\n${passed} بررسی موفق`);
