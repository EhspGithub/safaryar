import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { PDFDocument } from 'pdf-lib';
import * as M from '../src/core/model.js';
import { createStore } from '../src/core/storage.js';
import { addSampleTrip } from '../src/core/seed.js';
import { buildReport } from '../src/report/data.js';
import { reportHtml } from '../src/report/html.js';
import { reportPdf } from '../src/report/pdf.js';
import { FUND, computeLedger, suggestSettlement } from '../src/core/finance.js';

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

describe('کارت مادر: سناریوی ۹ نفره', () => {
  function trip9() {
    let s = M.emptyState();
    for (let i = 1; i <= 9; i++) s = M.savePerson(s, { firstName: `نفر${i}`, lastName: 'تست', weight: 1 });
    const ids = s.people.map((p) => p.id);
    s = M.saveTrip(s, { name: 'نه نفره', destination: 'x', startDate: '2026-06-01' });
    const t = s.trips[0].id;
    s = M.addParticipants(s, t, ids);
    return { s, ids, t };
  }
  const exp = (t, payerId, amount, ids) => ({ tripId: t, title: 'هزینه', categoryId: 'cat_1', amount, payerId, date: '2026-06-02', beneficiaryIds: ids });
  const dep = (t, id, amount) => ({ tripId: t, fromId: id, toId: FUND, amount, date: '2026-06-01' });
  // چهار نفر هر کدام ۹۰۰ هزار به کارت؛ ۲٬۷۰۰٬۰۰۰ از کارت و ۹۰۰٬۰۰۰ از کارت نفر پنجم برای همه
  function full() {
    let { s, ids, t } = trip9();
    for (const id of ids.slice(0, 4)) s = M.savePayment(s, dep(t, id, 900000));
    s = M.saveExpense(s, exp(t, FUND, 2700000, ids));
    s = M.saveExpense(s, exp(t, ids[4], 900000, ids));
    return { s, ids, t };
  }
  const row = (r, id) => r.people.find((p) => p.id === id);
  it('واریز از سهم کم می‌شود و هزینهٔ سفر حساب نمی‌شود', () => {
    const { s, ids, t } = full();
    const r = buildReport(s, t);
    expect(r.summary.total).toBe(3600000);
    expect(row(r, ids[0])).toMatchObject({ share: 400000, paid: 0, deposit: 900000, balance: 500000, status: 'creditor' });
    expect(row(r, ids[4])).toMatchObject({ share: 400000, paid: 900000, deposit: 0, balance: 500000 });
    expect(row(r, ids[8])).toMatchObject({ share: 400000, paid: 0, deposit: 0, balance: -400000, status: 'debtor' });
    expect(r.people.length).toBe(9);
    expect(r.summary).toMatchObject({ creditors: 5, debtors: 4 });
  });
  it('موجودی کارت و تراز صفر', () => {
    const { s, t } = full();
    const r = buildReport(s, t);
    expect(r.fund).toMatchObject({ deposits: 3600000, spent: 2700000, refunds: 0, balance: 900000 });
    expect(r.people.reduce((a, p) => a + p.balance, 0)).toBe(r.fund.balance);
    expect(r.people.reduce((a, p) => a + p.share, 0)).toBe(r.summary.total);
    const l = computeLedger(s.expenses, s.payments);
    expect(Object.values(l.rows).reduce((a, x) => a + x.balance, 0)).toBe(0);
    expect(r.summary.paymentsTotal).toBe(0);
  });
  it('پس از اجرای تسویه و برگشت از کارت همه صفر می‌شوند', () => {
    let { s, ids, t } = full();
    const bal = Object.fromEntries(Object.values(computeLedger(s.expenses, s.payments).rows).map((x) => [x.personId, x.balance]));
    for (const tr of suggestSettlement(bal)) s = M.savePayment(s, { tripId: t, fromId: tr.fromId, toId: tr.toId, amount: tr.amount, date: '2026-06-05' });
    const r = buildReport(s, t);
    expect(r.people.every((p) => p.balance === 0)).toBe(true);
    expect(r.fund.balance).toBe(0);
    expect(r.summary.remaining).toBe(0);
    expect(ids.length).toBe(9);
  });
  it('برگشت از کارت طلب را کم می‌کند', () => {
    let { s, ids, t } = full();
    s = M.savePayment(s, { tripId: t, fromId: FUND, toId: ids[0], amount: 500000, date: '2026-06-05' });
    const r = buildReport(s, t);
    expect(row(r, ids[0])).toMatchObject({ deposit: 400000, balance: 0, status: 'settled' });
    expect(r.fund).toMatchObject({ refunds: 500000, balance: 400000 });
  });
  it('لغو واریز و لغو هزینهٔ کارت', () => {
    let { s, ids, t } = full();
    const payId = s.payments[0].id;
    const expId = s.expenses[0].id;
    s = M.setPaymentStatus(s, payId, 'canceled');
    let r = buildReport(s, t);
    expect(row(r, ids[0])).toMatchObject({ deposit: 0, balance: -400000 });
    expect(r.fund.deposits).toBe(2700000);
    s = M.setExpenseStatus(s, expId, 'canceled');
    r = buildReport(s, t);
    expect(r.fund.spent).toBe(0);
    expect(r.summary.total).toBe(900000);
  });
  it('هزینهٔ بیش از واریز، موجودی منفی می‌دهد و جمع‌ها درست می‌ماند', () => {
    let { s, ids, t } = trip9();
    s = M.savePayment(s, dep(t, ids[0], 100));
    s = M.saveExpense(s, exp(t, FUND, 900, ids));
    const r = buildReport(s, t);
    expect(r.fund.balance).toBe(-800);
    expect(r.people.reduce((a, p) => a + p.balance, 0)).toBe(-800);
    expect(r.summary.remaining).toBe(800);
  });
  it('سفرها جدا و تغییر پرداخت‌کننده از فرد به کارت', () => {
    let { s, ids, t } = full();
    s = M.saveTrip(s, { name: 'دوم', destination: 'x', startDate: '2026-07-01' });
    const t2 = s.trips[1].id;
    s = M.addParticipants(s, t2, ids.slice(0, 2));
    s = M.savePayment(s, dep(t2, ids[0], 7));
    expect(buildReport(s, t).fund.deposits).toBe(3600000);
    expect(buildReport(s, t2).fund.deposits).toBe(7);
    const e = s.expenses[1];
    s = M.saveExpense(s, { ...e, payerId: FUND, beneficiaryIds: ids });
    const r = buildReport(s, t);
    expect(r.fund.spent).toBe(3600000);
    expect(row(r, ids[4]).paid).toBe(0);
  });
  it('اعتبارسنجی واریز', () => {
    const { s, ids, t } = trip9();
    expect(() => M.savePayment(s, dep(t, 'x', 5))).toThrow('طرفین');
    expect(() => M.savePayment(s, { ...dep(t, ids[0], 0) })).toThrow('مبلغ');
    expect(() => M.savePayment(s, { tripId: t, fromId: FUND, toId: FUND, amount: 5, date: '2026-06-01' })).toThrow('خود');
    expect(() => M.setFundName(s, t, '  ')).toThrow();
  });
  it('خروجی HTML و PDF کارت را نشان می‌دهد', async () => {
    const { s, t } = full();
    const r = buildReport(s, t);
    const html = reportHtml(r);
    for (const x of ['کارت مادر', 'جمع واریزها', '۹۰۰٬۰۰۰ تومان', 'طلب ۵۰۰٬۰۰۰ تومان', 'بدهی ۴۰۰٬۰۰۰ تومان']) expect(html).toContain(x);
    expect((await PDFDocument.load(await reportPdf(r, fonts))).getPageCount()).toBeGreaterThan(0);
  });
  it('سفر بدون کارت همان جدول ساده را دارد', () => {
    const { state, tripId } = addSampleTrip(M.emptyState());
    const html = reportHtml(buildReport(state, tripId));
    expect(html).not.toContain('واریز به کارت');
  });
});
