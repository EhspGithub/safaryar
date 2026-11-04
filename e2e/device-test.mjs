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
    // سوکت DevTools کمی بعد از بالا آمدن WebView آماده می‌شود.
    let t, last;
    for (let i = 0; i < 40 && !t; i++) {
      await sleep(1000);
      try {
        const targets = await (await fetch('http://127.0.0.1:9222/json')).json();
        t = targets.find((x) => x.url.includes('localhost'));
        last = targets;
      } catch (e) { last = e.message; }
    }
    if (!t) throw new Error('صفحهٔ برنامه پیدا نشد: ' + JSON.stringify(last));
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
const SHARED = '/storage/emulated/0/Documents/Safaryar';
/** لمس واقعی با adb؛ انتخاب فایل در WebView فقط با لمس کاربر باز می‌شود. مختصات از درخت دسترس‌پذیری گرفته می‌شود. */
async function realTap(p, text) {
  const r = JSON.parse(await p.eval(`(()=>{const e=[...document.querySelectorAll('button')].find(x=>x.innerText.includes(${JSON.stringify(text)}));e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect();return JSON.stringify({x:b.left+b.width/2,y:b.top+b.height/2,d:devicePixelRatio})})()`));
  await sleep(800);
  const again = JSON.parse(await p.eval(`(()=>{const e=[...document.querySelectorAll('button')].find(x=>x.innerText.includes(${JSON.stringify(text)}));const b=e.getBoundingClientRect();return JSON.stringify({x:b.left+b.width/2,y:b.top+b.height/2,d:devicePixelRatio})})()`));
  try { adb('shell uiautomator dump /sdcard/ui.xml'); } catch (e) { if (!String(e.stdout).includes('dumped')) throw e; }
  const xml = adb('exec-out cat /sdcard/ui.xml');
  const node = xml.split('<node').find((n) => n.includes('android.webkit.WebView'));
  if (!node) throw new Error('WebView در نمای دستگاه پیدا نشد');
  const [, left, top] = node.match(/bounds="\[(\d+),(\d+)\]/).map(Number);
  adb(`shell input tap ${Math.round(left + again.x * r.d)} ${Math.round(top + again.y * r.d)}`);
}
const focus = () => adb('shell dumpsys window | grep -E "mCurrentFocus" || true').split('\n')[0].trim();
const toast = (p) => p.eval(`document.querySelector('.toast')?.innerText || ''`);

let page = await launch();

// ریشهٔ خطای گوشی: بازنویسی فایلی که نصب قبلی ساخته
const direct = (name) => `(async()=>{try{await window.Capacitor.Plugins.Filesystem.writeFile({path:'Safaryar/${name}',directory:'DOCUMENTS',data:'e30=',recursive:true});return 'ok'}catch(e){return 'ERR '+e.message}})()`;
console.log('diag write fresh:', await page.eval(direct('diag.json')));
page.close();
adb(`uninstall ${PKG}`);
adb('install -r apk-debug/app-debug.apk');
page = await launch();
console.log('diag overwrite after reinstall:', await page.eval(direct('diag.json')));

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

// پشتیبان: دو بار پشت سر هم
for (let i = 1; i <= 2; i++) {
  await page.tap('ذخیره پشتیبان');
  await page.waitText('Documents/Safaryar');
  console.log(`backup ${i}:`, await toast(page));
  await sleep(1200);
}
const backups = adb(`shell ls ${SHARED}/`).split('\n').filter((f) => f.startsWith('safaryar-backup'));
if (backups.length < 2) throw new Error('فایل‌های پشتیبان ساخته نشدند: ' + backups);
adb(`pull "${SHARED}/${backups[0]}" ${OUT}/backup.json`);
if (!Array.isArray(JSON.parse(fs.readFileSync(`${OUT}/backup.json`, 'utf8')).trips)) throw new Error('فایل پشتیبان نامعتبر است');
ok('پشتیبان دو بار ذخیره شد و معتبر است');

// ارسال پشتیبان: منوی اشتراک باید باز شود
async function expectChooser(label, click) {
  await click();
  await sleep(3500);
  const w = focus();
  console.log(`${label} window:`, w, 'toast:', await toast(page));
  if (!/chooser|resolver|intentresolver/i.test(w)) throw new Error(`منوی اشتراک باز نشد: ${label}`);
  screencap(`share-${label}`);
  adb('shell input keyevent 4');
  await sleep(1500);
  if (!focus().includes(PKG)) { adb('shell input keyevent 4'); await sleep(1500); }
  await sleep(500);
  const err = await toast(page);
  if (/نشد|خطا/.test(err)) throw new Error(`خطا پس از بستن منو: ${err}`);
}
await expectChooser('backup', () => page.tap('ارسال پشتیبان'));
ok('منوی اشتراک پشتیبان باز شد');

// بازیابی: پنجرهٔ انتخاب فایل باید باز شود و برنامه پس از بازگشت سالم بماند
await realTap(page, 'بازیابی پشتیبان');
await sleep(3500);
const picker = focus();
console.log('restore window:', picker);
if (picker.includes(PKG)) throw new Error('انتخاب‌گر فایل باز نشد');
screencap('restore-picker');
adb('shell input keyevent 4');
await sleep(2000);
ok('انتخاب‌گر فایل بازیابی باز شد');

await page.tap('ساختن سفر نمونه');
await page.waitText('۱٬۶۰۰٬۰۰۰ تومان');
screencap('02-trip');
await sleep(1500);
ok('سفر نمونه در فایل برنامه ثبت شد');

// واریز به کارت روی دستگاه
await page.eval(`[...document.querySelectorAll('[role=tab]')].find(x=>x.innerText==='کارت').click()`);
await page.waitText('موجودی');
await page.eval(`document.querySelector('[data-act=deposit]').click()`);
await sleep(500);
await page.eval(`(()=>{const s=document.querySelector('[name=fromId]');s.value=s.options[1].value;s.dispatchEvent(new Event('change',{bubbles:true}));const a=document.querySelector('[name=payAmount]');a.value='500000';a.dispatchEvent(new Event('input',{bubbles:true}))})()`);
await sleep(300);
await page.tap('ثبت واریز');
await page.waitText('واریز ثبت شد');
screencap('02b-fund');
await sleep(1500);
ok('واریز به کارت ثبت شد');

await page.tap('گزارش');
await page.waitText('دریافت PDF');
screencap('03-report');
for (const [act, ext] of [['pdf', '.pdf'], ['pdf', '.pdf'], ['html', '.html']]) {
  await sleep(1300);
  await page.eval(`document.querySelector('[data-act=${act}]').click()`);
  await sleep(2500);
  const t = await toast(page);
  console.log(`${act}:`, t);
  if (!t.includes('Documents/Safaryar')) throw new Error(`${act} ذخیره نشد: ${t}`);
}
const files = adb(`shell ls ${SHARED}/`).split('\n');
console.log(files.join(' , '));
const pdfs = files.filter((f) => f.endsWith('.pdf'));
if (pdfs.length < 2 || !files.some((f) => f.endsWith('.html'))) throw new Error('فایل‌های گزارش کامل نیستند');
adb(`pull "${SHARED}/${pdfs[0]}" ${OUT}/report.pdf`);
const pdf = fs.readFileSync(`${OUT}/report.pdf`);
if (pdf.subarray(0, 5).toString() !== '%PDF-') throw new Error('فایل PDF نامعتبر است');
ok(`PDF و HTML ذخیره شدند (${pdf.length} بایت)`);
screencap('04-pdf-saved');
await expectChooser('pdf', async () => { await page.tap('اشتراک PDF'); });
ok('منوی اشتراک PDF باز شد');

page.close();
adb(`shell am force-stop ${PKG}`);
await sleep(1500);
page = await launch();
await page.waitText('سفر نمونه مریوان');
await page.tap('گزارش');
await page.waitText('۱٬۶۰۰٬۰۰۰ تومان');
await page.waitText('۵۰۰٬۰۰۰');
screencap('05-after-restart');
ok('داده و واریز پس از بستن کامل برنامه ماند');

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
