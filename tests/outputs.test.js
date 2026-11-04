import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { PDFDocument } from 'pdf-lib';
import * as M from '../src/core/model.js';
import { createStore } from '../src/core/storage.js';
import { addSampleTrip } from '../src/core/seed.js';
import { buildReport } from '../src/report/data.js';
import { reportHtml } from '../src/report/html.js';
import { reportPdf } from '../src/report/pdf.js';

const fonts = { regular: fs.readFileSync('node_modules/vazirmatn/fonts/ttf/Vazirmatn-Regular.ttf'), bold: fs.readFileSync('node_modules/vazirmatn/fonts/ttf/Vazirmatn-Bold.ttf') };
const sample = () => addSampleTrip(M.emptyState());

describe('خروجی‌ها', () => {
  it('سفر نمونه با نتیجهٔ مرجع یکی است', () => {
    const { state, tripId } = sample();
    const r = buildReport(state, tripId);
    expect(r.summary.total).toBe(1600000);
        expect(r.summary).toMatchObject({ debtors: 2, creditors: 1, remaining: 400000 });
  });
  it('گزارش HTML مستقل است و سفر دیگر را نمی‌آورد', () => {
    let { state, tripId } = sample();
    const a = state.people[0].id;
    state = M.saveTrip(state, { name: 'سفر شیراز', destination: 'شیراز', startDate: '2026-06-01' });
    const t2 = state.trips[1].id;
    state = M.addParticipants(state, t2, [a]);
    state = M.saveExpense(state, { tripId: t2, title: 'هزینهٔ شیراز', categoryId: 'cat_1', amount: 7, payerId: a, date: '2026-06-01', beneficiaryIds: [a] });
    const html = reportHtml(buildReport(state, tripId));
    expect(html).toContain('گزارش مالی سفر');
    expect(html).toContain('۱٬۶۰۰٬۰۰۰ تومان');
    expect(html).not.toContain('هزینهٔ شیراز');
    expect(html).toContain('پرداخت‌کننده');
    expect(html).not.toContain('چه کسی به چه کسی');
    expect(html).not.toContain('مانده نهایی');
    expect(html).toContain('سهم هر فرد');
    expect(html).not.toContain('افراد مشمول');
    expect(html).not.toMatch(/<script|https?:\/\//);
  });
  it('HTML ورودی کاربر را امن می‌کند', () => {
    let { state, tripId } = sample();
    state = M.saveTrip(state, { ...state.trips[0], name: '<img src=x>' });
    expect(reportHtml(buildReport(state, tripId))).not.toContain('<img');
  });
  it('PDF واقعی و چندصفحه‌ای ساخته می‌شود', async () => {
    let { state, tripId } = sample();
    const ids = state.people.map((p) => p.id);
    for (let i = 0; i < 60; i++) state = M.saveExpense(state, { tripId, title: `هزینه ${i}`, categoryId: 'cat_1', amount: 1000 + i, payerId: ids[i % 3], date: '2026-06-01', beneficiaryIds: ids });
    const bytes = await reportPdf(buildReport(state, tripId), fonts);
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe('%PDF-');
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1);
  });
  it('PDF سفر بدون هزینه هم ساخته می‌شود', async () => {
    let s = M.saveTrip(M.emptyState(), { name: 'خالی', destination: 'x', startDate: '2026-01-01' });
    expect((await PDFDocument.load(await reportPdf(buildReport(s, s.trips[0].id), fonts))).getPageCount()).toBe(1);
  });
});

function memFs(files = {}, failOn) {
  return {
    files,
    async read(n) { if (!(n in files)) throw new Error('none'); return files[n]; },
    async write(n, t) { if (failOn === n) throw new Error('disk'); files[n] = t; },
    async replace(a, b) { if (failOn === 'replace') throw new Error('crash'); files[b] = files[a]; delete files[a]; },
  };
}
describe('ذخیره‌سازی', () => {
  const s1 = () => sample().state;
  it('ذخیره و بارگذاری', async () => {
    const fs1 = memFs(); const st = createStore(fs1);
    expect((await st.load()).state.trips).toEqual([]);
    await st.save(s1());
    expect((await createStore(fs1).load()).state.trips.length).toBe(1);
  });
  it('فایل خراب از نسخهٔ قبلی بازیابی می‌شود', async () => {
    const f = memFs(); const st = createStore(f);
    await st.save(s1()); await st.save(s1());
    f.files['safaryar.json'] = '{"trunc';
    const r = await createStore(f).load();
    expect(r.recovered).toBe(true); expect(r.state.trips.length).toBe(1);
  });
  it('قطع شدن هنگام جایگزینی داده را از بین نمی‌برد', async () => {
    const f = memFs(); await createStore(f).save(s1());
    delete f.files['safaryar.json']; f.files['safaryar.tmp.json'] = JSON.stringify(s1());
    expect((await createStore(f).load()).state.trips.length).toBe(1);
  });
  it('خرابی کامل پنهان نمی‌ماند و داده را با خالی عوض نمی‌کند', async () => {
    await expect(createStore(memFs({ 'safaryar.json': 'xx' })).load()).rejects.toThrow('خراب');
  });
  it('خطای نوشتن به برنامه گزارش می‌شود', async () => {
    await expect(createStore(memFs({}, 'safaryar.tmp.json')).save(s1())).rejects.toThrow('disk');
  });
});

describe('فهرست آماده وسایل', () => {
  it('در اجرای اول اضافه می‌شود', async () => {
    const { state } = await createStore(memFs()).load();
    expect(state.items.length).toBe(M.STARTER_ITEMS.length);
    expect(state.items.some((i) => i.name === 'چسب زخم')).toBe(true);
    expect(new Set(state.items.map((i) => i.name)).size).toBe(state.items.length);
  });
  it('به دادهٔ قبلی اضافه می‌شود و وسیلهٔ موجود تکرار نمی‌شود', async () => {
    const old = M.saveItem(M.emptyState(), { name: 'چادر', defaultQty: 5 });
    const { state } = await createStore(memFs({ 'safaryar.json': JSON.stringify(old) })).load();
    expect(state.items.filter((i) => i.name === 'چادر')).toEqual([expect.objectContaining({ defaultQty: 5 })]);
    expect(state.items.length).toBe(M.STARTER_ITEMS.length);
  });
  it('وسیلهٔ حذف‌شده برنمی‌گردد', async () => {
    const f = memFs(); const st = createStore(f);
    let { state } = await st.load();
    state = M.removeItem(state, state.items[0].id);
    await st.save(state);
    expect((await createStore(f).load()).state.items.length).toBe(M.STARTER_ITEMS.length - 1);
  });
});
