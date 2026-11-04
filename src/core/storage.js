// ذخیرهٔ پایدار: کل وضعیت یک فایل JSON است و نوشتن مرحله‌ای انجام می‌شود
// (موقت، نسخهٔ قبلی، جایگزینی) تا قطع برق یا بستن برنامه دادهٔ قبلی را خراب نکند.
import { emptyState, migrate, seedItems } from './model.js';

const MAIN = 'safaryar.json', BAK = 'safaryar.bak.json', TMP = 'safaryar.tmp.json';

export function createStore(fs) {
  let pending = null;
  let running = null;

  async function readValid(name) {
    try {
      const text = await fs.read(name);
      return text ? migrate(JSON.parse(text)) : null;
    } catch { return null; }
  }
  const load = async () => { const r = await loadRaw(); return { ...r, state: seedItems(r.state) }; };
  async function loadRaw() {
    const main = await fs.read(MAIN).catch(() => null);
    if (!main) {
      // فایل اصلی نیست: شاید نوشتن قبلی نیمه‌کاره مانده باشد.
      const rescue = (await readValid(TMP)) || (await readValid(BAK));
      return rescue ? { state: rescue, recovered: true } : { state: emptyState(), recovered: false };
    }
    try {
      return { state: migrate(JSON.parse(main)), recovered: false };
    } catch {
      const rescue = (await readValid(BAK)) || (await readValid(TMP));
      if (rescue) return { state: rescue, recovered: true };
      throw new Error('فایل اطلاعات برنامه خراب است و نسخهٔ سالمی از آن پیدا نشد');
    }
  }
  async function writeOnce(state) {
    const text = JSON.stringify(state);
    await fs.write(TMP, text);
    const old = await fs.read(MAIN).catch(() => null);
    if (old) await fs.write(BAK, old);
    await fs.replace(TMP, MAIN);
  }
  /** نوشتن‌ها پشت سر هم اجرا می‌شوند و فقط آخرین وضعیت در صف می‌ماند. */
  function save(state) {
    pending = state;
    if (!running) {
      running = (async () => {
        try {
          while (pending) { const s = pending; pending = null; await writeOnce(s); }
        } finally { running = null; }
      })();
    }
    return running;
  }
  return { load, save };
}
