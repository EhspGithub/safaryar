// اجرای واقعی روی WebView اندروید با پروتکل DevTools (WebView مدیریت context مرورگر را نمی‌پذیرد، پس اتصال مستقیم است).
import { execSync } from 'child_process';
import fs from 'fs';

const PKG = 'com.safaryar.app';
const OUT = 'device-out';
const adb = (c) => execSync(`adb ${c}`, { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (m) => console.log('✓', m);
function screencap(n) {
  const png = execSync('adb exec-out screencap -p', { maxBuffer: 3e7 });
  fs.writeFileSync(`${OUT}/${n}.png`, png);
}

class Page {
  static async open() {
    const pid = adb(`shell pidof ${PKG}`);
    adb('forward --remove-all');
    adb(`forward tcp:9222 localabstract:webview_devtools_remote_${pid}`);
    await sleep(800);
    const targets = await (await fetch('http://127.0.0.1:9222/json')).json();
    const t = targets.find((x) => x.url.includes('localhost'));
    if (!t) throw new Error('صفحهٔ برنامه پیدا نشد: ' + JSON.stringify(targets));
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const p = new Page(); p.ws = ws; p.id = 0; p.wait = new Map();
    ws.onclose = () => { for (const r of p.wait.values()) r({ result: { exceptionDetails: { exception: { description: 'اتصال به WebView قطع شد؛ برنامه یا شبیه‌ساز از کار افتاد' } } } }); p.wait.clear(); };
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (p.wait.has(m.id)) { p.wait.get(m.id)(m); p.wait.delete(m.id); } };
    return p;
  }
  async eval(expr) {
    const id = ++this.id;
    const m = await new Promise((res) => { this.wait.set(id, res); this.ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } })); });
    if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || 'خطای صفحه');
    return m.result.result.value;
  }
  async waitText(text, ms = 20000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await this.eval(`document.body.innerText.includes(${JSON.stringify(text)})`)) return;
      await sleep(250);
    }
    throw new Error(`متن دیده نشد: ${text}\n` + (await this.eval('document.body.innerText')).slice(0, 800));
  }
  async tap(text) {
    await sleep(400);
    const done = await this.eval(`(()=>{const b=[...document.querySelectorAll('button')].filter(x=>x.innerText.trim()===${JSON.stringify(text)}||x.innerText.trim().startsWith(${JSON.stringify(text)}));const e=b[b.length-1];if(e){e.click();return true}return false})()`);
    if (!done) throw new Error(`دکمه پیدا نشد: ${text}`);
    await sleep(300);
  }
  close() { this.ws.close(); }
}
async function launch() {
  adb(`shell monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`);
  await sleep(8000);
  return Page.open();
}

fs.mkdirSync(OUT, { recursive: true });
let page = await launch();
if (!(await page.eval('window.Capacitor?.isNativePlatform?.()'))) throw new Error('پل بومی فعال نیست');
ok('برنامه با پل بومی بالا آمد');
console.log(await page.eval('navigator.userAgent'));
await page.waitText('ایجاد اولین سفر');
screencap('01-first-run');
const layout = await page.eval(`JSON.stringify((()=>{const r=s=>document.querySelector(s).getBoundingClientRect();return {brandTop:r('.topbar h1').top,tabBottom:r('.tabbar').bottom,h:innerHeight,overflow:document.documentElement.scrollWidth-innerWidth,sa:getComputedStyle(document.querySelector('.topbar')).paddingTop}})())`);
console.log('layout', layout);
if (JSON.parse(layout).overflow > 0) throw new Error('اسکرول افقی');
if (JSON.parse(layout).tabBottom > JSON.parse(layout).h + 1) throw new Error('نوار پایین بیرون از صفحه است');

await page.tap('بیشتر');
await page.tap('تنظیمات');
await page.tap('ساختن سفر نمونه');
await page.waitText('۱٬۶۰۰٬۰۰۰ تومان');
screencap('02-trip');
await sleep(1500);
ok('سفر نمونه در فایل برنامه ثبت شد');

await page.tap('گزارش');
await page.waitText('دریافت PDF');
screencap('03-report');
await page.eval(`document.querySelector('[data-act=pdf]').click()`);
await page.waitText('Documents/Safaryar');
await sleep(800);
const files = adb('shell ls /storage/emulated/0/Documents/Safaryar/');
console.log(files);
const name = files.split('\n').find((f) => f.endsWith('.pdf'));
if (!name) throw new Error('PDF در حافظه پیدا نشد');
adb(`pull "/storage/emulated/0/Documents/Safaryar/${name}" ${OUT}/report.pdf`);
const pdf = fs.readFileSync(`${OUT}/report.pdf`);
if (pdf.subarray(0, 5).toString() !== '%PDF-') throw new Error('فایل PDF نامعتبر است');
ok(`PDF واقعی ذخیره شد (${pdf.length} بایت)`);
screencap('04-pdf-saved');

page.close();
adb(`shell am force-stop ${PKG}`);
await sleep(1500);
page = await launch();
await page.waitText('سفر نمونه مریوان');
await page.tap('گزارش');
await page.waitText('۱٬۶۰۰٬۰۰۰ تومان');
screencap('05-after-restart');
ok('داده پس از بستن کامل برنامه ماند');

// اگر پنجرهٔ سیستمی جلوی برنامه باشد، کلید بازگشت به آن می‌رسد؛ پس پنجرهٔ فعال ثبت می‌شود تا علت معلوم باشد.
const focus = () => adb('shell dumpsys window | grep -E "mCurrentFocus" || true').split('\n')[0].trim();
let backed = false;
for (let i = 1; i <= 3 && !backed; i++) {
  const before = focus();
  adb('shell input keyevent 4');
  await sleep(2500);
  backed = await page.eval(`document.body.innerText.includes('آخرین هزینه‌ها')`);
  console.log(`back ${i}: ${backed ? 'worked' : 'no change'}; focus=${before}`);
  if (!backed && !before.includes(PKG)) adb('shell am start -n com.safaryar.app/.MainActivity');
}
if (!backed) throw new Error('دکمهٔ بازگشت کار نکرد');
if (!adb(`shell pidof ${PKG}`)) throw new Error('دکمهٔ بازگشت برنامه را بست');
ok('دکمهٔ بازگشت گوشی به داشبورد برگشت');

await page.tap('ثبت هزینه');
await page.waitText('عنوان هزینه');
await page.eval(`document.querySelector('[name=title]').focus()`);
adb('shell input keyevent 62');
await sleep(2500);
const kb = await page.eval(`JSON.stringify({h:innerHeight,foot:document.querySelector('.sheet-foot').getBoundingClientRect().bottom,vv:visualViewport.height})`);
console.log('keyboard', kb);
screencap('06-keyboard');
page.close();
console.log('آزمون دستگاه موفق بود');
process.exit(0);
