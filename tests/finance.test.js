import { describe, it, expect } from 'vitest';
import { splitAmount, computeLedger, suggestSettlement, settlementStatus, remainingToSettle } from '../src/core/finance.js';
import * as M from '../src/core/model.js';

const w = (...pairs) => pairs.map(([personId, weight]) => ({ personId, weight }));
const eq = (ids) => ids.map((personId) => ({ personId, weight: 1 }));
const ex = (amount, payerId, ids, extra = {}) => ({ amount, payerId, beneficiaries: Array.isArray(ids[0]) ? w(...ids) : eq(ids), status: 'active', ...extra });
const pay = (fromId, toId, amount, extra = {}) => ({ fromId, toId, amount, status: 'active', ...extra });
const balancesOf = (l) => Object.fromEntries(Object.values(l.rows).map((r) => [r.personId, r.balance]));
const sumShares = (l) => Object.values(l.rows).reduce((s, r) => s + r.share, 0);

const marivan = [ex(900000, 'ali', ['ali', 'reza', 'mohsen']), ex(400000, 'reza', ['ali', 'reza']), ex(300000, 'mohsen', ['reza', 'mohsen'])];

describe('تست مرجع مریوان', () => {
  const l = computeLedger(marivan);
  it('جمع و سهم و تراز', () => {
    expect(l.total).toBe(1600000);
    expect(l.rows.ali).toMatchObject({ share: 500000, paid: 900000, balance: 400000 });
    expect(l.rows.reza).toMatchObject({ share: 650000, paid: 400000, balance: -250000 });
    expect(l.rows.mohsen).toMatchObject({ share: 450000, paid: 300000, balance: -150000 });
  });
  it('پیشنهاد تسویه', () => {
    expect(suggestSettlement(balancesOf(l))).toEqual([
      { fromId: 'reza', toId: 'ali', amount: 250000 },
      { fromId: 'mohsen', toId: 'ali', amount: 150000 },
    ]);
  });
});

describe('سناریوهای الزامی', () => {
  it('۱. پرداخت برای خود', () => { expect(computeLedger([ex(5000, 'a', ['a'])]).rows.a.balance).toBe(0); });
  it('۲. یک نفر برای همه', () => {
    const l = computeLedger([ex(900, 'a', ['a', 'b', 'c'])]);
    expect(balancesOf(l)).toEqual({ a: 600, b: -300, c: -300 });
  });
  it('۳. هر فرد بخشی را می‌پردازد', () => {
    const l = computeLedger([ex(300, 'a', ['a', 'b', 'c']), ex(600, 'b', ['a', 'b', 'c'])]);
    expect(balancesOf(l)).toEqual({ a: 0, b: 300, c: -300 });
  });
  it('۴ و ۵. تقسیم بین دو نفر و فرد غیرمشمول', () => {
    const l = computeLedger([ex(1000, 'a', ['a', 'b'])]);
    expect(l.rows.c).toBeUndefined();
    expect(balancesOf(l)).toEqual({ a: 500, b: -500 });
  });
  it('۶. وزن متفاوت', () => {
    expect(splitAmount(1000000, w(['a', 1], ['b', 2]))).toEqual({ a: 333333, b: 666667 });
  });
  it('۷. باقیمانده: جمع دقیق و مستقل از ترتیب', () => {
    const a = splitAmount(100, w(['x', 1], ['y', 1], ['z', 1]));
    const b = splitAmount(100, w(['z', 1], ['x', 1], ['y', 1]));
    expect(a).toEqual(b);
    expect(a.x + a.y + a.z).toBe(100);
  });
  it('۸. پرداخت جزئی', () => {
    const l = computeLedger(marivan, [pay('reza', 'ali', 100000)]);
    expect(l.rows.reza.balance).toBe(-150000);
    expect(l.rows.ali.balance).toBe(300000);
    expect(l.total).toBe(1600000); // پرداخت تسویه هزینه نیست
    const row = settlementStatus(l, [pay('reza', 'ali', 100000)]).find((r) => r.fromId === 'reza');
    expect(row).toMatchObject({ state: 'partial', paid: 100000, remaining: 150000, total: 250000 });
  });
  it('۹ و ۱۵. پرداخت کامل و صفر شدن تراز', () => {
    const ps = [pay('reza', 'ali', 250000), pay('mohsen', 'ali', 150000)];
    const l = computeLedger(marivan, ps);
    expect(Object.values(l.rows).every((r) => r.balance === 0)).toBe(true);
    expect(remainingToSettle(l)).toBe(0);
    expect(settlementStatus(l, ps).map((r) => r.state)).toEqual(['paid', 'paid']);
  });
  it('۱۰. هزینه و پرداخت لغوشده حساب نمی‌شوند', () => {
    const l = computeLedger([...marivan, ex(999, 'a', ['a', 'b'], { status: 'canceled' })], [pay('reza', 'ali', 5, { status: 'canceled' })]);
    expect(l.total).toBe(1600000);
    expect(l.rows.a).toBeUndefined();
    expect(l.rows.reza.balance).toBe(-250000);
  });
  it('۱۱. سفر بدون هزینه', () => {
    const l = computeLedger([]);
    expect(l.total).toBe(0);
    expect(suggestSettlement(balancesOf(l))).toEqual([]);
    expect(settlementStatus(l)).toEqual([]);
  });
  it('۱۳ و ۱۴. جمع سهم‌ها و ترازها در دادهٔ تصادفی', () => {
    let seed = 42;
    const rnd = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let round = 0; round < 300; round++) {
      const people = Array.from({ length: 2 + rnd(9) }, (_, i) => `p${i}`);
      const expenses = Array.from({ length: 1 + rnd(25) }, () => {
        const list = people.filter(() => rnd(2)); if (!list.length) list.push(people[0]);
        return ex(1 + rnd(9999999), people[rnd(people.length)], list.map((id) => [id, 1 + rnd(5)]));
      });
      const l = computeLedger(expenses);
      expect(sumShares(l)).toBe(l.total);
      const bal = balancesOf(l);
      expect(Object.values(bal).reduce((a, b) => a + b, 0)).toBe(0);
      const plan = suggestSettlement(bal);
      const after = { ...bal };
      for (const t of plan) {
        expect(t.amount).toBeGreaterThan(0);
        expect(t.fromId).not.toBe(t.toId);
        after[t.fromId] += t.amount; after[t.toId] -= t.amount;
      }
      expect(Object.values(after).every((v) => v === 0)).toBe(true); // ۱۵
    }
  });
});

describe('الگوریتم تسویه', () => {
  it('کمینهٔ مطلق انتقال را پیدا می‌کند', () => {
    // حریصانهٔ ساده اینجا ۴ انتقال می‌دهد؛ با دو گروه جمع‌صفر ۳ تا کافی است.
    const plan = suggestSettlement({ a: -7, b: -5, c: 5, d: 3, e: 4 });
    expect(plan.length).toBe(3);
  });
  it('قطعی است', () => {
    const b = { a: -7, b: -5, c: 5, d: 3, e: 4 };
    expect(suggestSettlement(b)).toEqual(suggestSettlement({ e: 4, d: 3, c: 5, b: -5, a: -7 }));
  });
  it('گروه بزرگ با روش حریصانه درست می‌ماند', () => {
    const b = {}; for (let i = 0; i < 20; i++) b[`p${i}`] = i < 10 ? -(i + 1) * 100 : (i - 9) * 100;
    const after = { ...b };
    for (const t of suggestSettlement(b)) { after[t.fromId] += t.amount; after[t.toId] -= t.amount; }
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
  });
  it('مجموع غیرصفر رد می‌شود', () => { expect(() => suggestSettlement({ a: 1 })).toThrow(); });
});

function setup() {
  let s = M.emptyState();
  for (const [firstName, lastName, weight] of [['علی','حسن‌پور',1],['رضا','احمدی',2],['محسن','محمدی',1]]) s = M.savePerson(s, { firstName, lastName, weight });
  const [a, r, m] = s.people.map((p) => p.id);
  s = M.saveTrip(s, { name: 'مریوان', destination: 'مریوان', startDate: '2026-05-01' });
  const t = s.trips[0].id;
  s = M.addParticipants(s, t, [a, r, m]);
  return { s, a, r, m, t };
}
const base = (t, a, ids) => ({ tripId: t, title: 'شام', categoryId: 'cat_1', amount: 1000, payerId: a, date: '2026-05-01', beneficiaryIds: ids });

describe('مدل و یکپارچگی داده', () => {
  it('افراد و عضویت تکراری', () => {
    const { s, a, t } = setup();
    expect(M.findDuplicatePerson(s, { firstName: 'علي', lastName: 'حسن‌پور' })).toBeTruthy();
    expect(() => M.addParticipants(s, t, [a])).toThrow('قبلاً');
    expect(() => M.savePerson(s, { firstName: 'x', lastName: 'y', weight: 0 })).toThrow();
    expect(() => M.savePerson(s, { firstName: 'x', lastName: 'y', weight: 1.5 })).toThrow();
  });
  it('هزینه: اعتبارسنجی', () => {
    const { s, a, r, t } = setup();
    expect(() => M.saveExpense(s, { ...base(t, a, []) })).toThrow('دست‌کم');
    expect(() => M.saveExpense(s, { ...base(t, a, [r]), amount: -5 })).toThrow('مبلغ');
    expect(() => M.saveExpense(s, { ...base(t, a, [r]), amount: 0 })).toThrow('مبلغ');
    expect(() => M.saveExpense(s, { ...base(t, a, [r]), amount: 10.5 })).toThrow('مبلغ');
    expect(() => M.saveExpense(s, base(t, a, ['outsider']))).toThrow('عضو');
    expect(() => M.saveExpense(s, base(t, 'outsider', [r]))).toThrow('پرداخت‌کننده');
  });
  it('۱۶. تغییر وزن فرد سوابق قدیمی را تغییر نمی‌دهد', () => {
    let { s, a, r, t } = setup();
    s = M.saveExpense(s, base(t, a, [a, r]));
    const before = computeLedger(s.expenses).rows[r].share;
    expect(before).toBe(667); // وزن ۲ از ۳
    s = M.savePerson(s, { ...s.people.find((p) => p.id === r), weight: 5 });
    expect(computeLedger(s.expenses).rows[r].share).toBe(before);
    s = M.setParticipantWeight(s, t, r, 3); // تصمیم صریح فقط برای هزینه‌های بعدی
    expect(computeLedger(s.expenses).rows[r].share).toBe(before);
    const edited = M.saveExpense(s, { ...base(t, a, [a, r]), id: s.expenses[0].id, amount: 3000 });
    expect(edited.expenses[0].beneficiaries.find((b) => b.personId === r).weight).toBe(2);
  });
  it('خروج عضو، هزینهٔ قبلی را تغییر نمی‌دهد و عضو از انتخاب جدید خارج می‌شود', () => {
    let { s, a, r, m, t } = setup();
    s = M.saveExpense(s, base(t, a, [a, r, m]));
    const snap = JSON.stringify(s.expenses);
    s = M.removeParticipant(s, t, m);
    expect(JSON.stringify(s.expenses)).toBe(snap);
    expect(s.trips[0].participants.find((p) => p.personId === m).left).toBe(true);
    expect(() => M.saveExpense(s, base(t, a, [m]))).toThrow('عضو');
  });
  it('۱۲. گزارش سفرها مخلوط نمی‌شود', () => {
    let { s, a, r, t } = setup();
    s = M.saveTrip(s, { name: 'دوم', destination: 'شیراز', startDate: '2026-06-01' });
    const t2 = s.trips[1].id;
    s = M.addParticipants(s, t2, [a, r]);
    s = M.saveExpense(s, base(t, a, [a, r]));
    s = M.saveExpense(s, { ...base(t2, r, [a, r]), amount: 7000 });
    expect(computeLedger(M.tripExpenses(s, t)).total).toBe(1000);
    expect(computeLedger(M.tripExpenses(s, t2)).total).toBe(7000);
  });
  it('پرداخت: به خود و تکراری', () => {
    let { s, a, r, t } = setup();
    const p = { tripId: t, fromId: a, toId: r, amount: 10, date: '2026-05-02' };
    expect(() => M.savePayment(s, { ...p, toId: a })).toThrow('خود');
    s = M.savePayment(s, p);
    expect(M.findDuplicatePayment(s, p)).toBeTruthy();
  });
  it('وسایل سفرها مستقل‌اند و پیش‌فرض تغییر نمی‌کند', () => {
    let { s, t } = setup();
    s = M.saveItem(s, { name: 'چادر', defaultQty: 2 });
    const i = s.items[0].id;
    s = M.saveTrip(s, { name: 'دوم', destination: 'x', startDate: '2026-06-01' });
    const t2 = s.trips[1].id;
    s = M.addTripItems(s, t, [i]); s = M.addTripItems(s, t2, [i]);
    s = M.updateTripItem(s, t, s.trips[0].items[0].id, { qty: 9, acquired: true });
    expect(s.trips[1].items[0]).toMatchObject({ qty: 2, acquired: false });
    expect(s.items[0].defaultQty).toBe(2);
    expect(s.expenses.length).toBe(0); // تهیهٔ وسیله هزینه نمی‌سازد
    s = M.removeItem(s, i);
    expect(s.items[0].active).toBe(false); // سابقه دارد، پس فقط غیرفعال
  });
  it('پشتیبان نامعتبر رد می‌شود', () => {
    expect(() => M.migrate({ foo: 1 })).toThrow();
    expect(() => M.migrate({ ...M.emptyState(), schemaVersion: 99 })).toThrow();
    expect(M.migrate(JSON.parse(JSON.stringify(setup().s))).people.length).toBe(3);
  });
});

describe('سفر پیش‌فرض و حذف سفر', () => {
  const T = (id, status, startDate, endDate = '') => ({ id, status, startDate, endDate });
  const today = '2026-06-10';
  it('سفر در جریان اول است، حتی با تاریخ دورتر', () => {
    expect(M.defaultTrip([T('a', 'planned', '2026-06-11'), T('b', 'active', '2026-01-01')], today).id).toBe('b');
  });
  it('بعد از آن، شروع نزدیک‌تر', () => {
    expect(M.defaultTrip([T('far', 'planned', '2026-09-01'), T('near', 'planned', '2026-06-20'), T('old', 'done', '2026-06-09')], today).id).toBe('near');
  });
  it('امروز داخل بازهٔ سفر فاصلهٔ صفر دارد', () => {
    expect(M.defaultTrip([T('soon', 'planned', '2026-06-11'), T('now', 'planned', '2026-06-01', '2026-06-20')], today).id).toBe('now');
  });
  it('لغوشده فقط اگر سفر دیگری نباشد', () => {
    expect(M.defaultTrip([T('x', 'canceled', today), T('y', 'done', '2020-01-01')], today).id).toBe('y');
    expect(M.defaultTrip([T('x', 'canceled', today)], today).id).toBe('x');
    expect(M.defaultTrip([], today)).toBeUndefined();
  });
  it('حذف سفر فقط دادهٔ همان سفر را پاک می‌کند', () => {
    let { s, a, r, t } = setup();
    s = M.saveTrip(s, { name: 'دوم', destination: 'x', startDate: '2026-06-01' });
    const t2 = s.trips[1].id;
    s = M.addParticipants(s, t2, [a, r]);
    s = M.saveExpense(s, base(t, a, [a, r]));
    s = M.saveExpense(s, base(t2, a, [a, r]));
    s = M.savePayment(s, { tripId: t, fromId: r, toId: a, amount: 5, date: '2026-06-02' });
    s = M.savePayment(s, { tripId: t2, fromId: r, toId: a, amount: 7, date: '2026-06-02' });
    s = M.deleteTrip(s, t);
    expect(s.trips.map((x) => x.id)).toEqual([t2]);
    expect(s.expenses.every((e) => e.tripId === t2)).toBe(true);
    expect(s.payments.map((p) => p.amount)).toEqual([7]);
    expect(s.people.length).toBe(3);
  });
});
