// هستهٔ مالی سفریار. همهٔ مبالغ عدد صحیح تومان هستند و هیچ محاسبهٔ اعشاری ذخیره نمی‌شود.
// این ماژول خالص است: نه به رابط کاربری وابسته است و نه به ذخیره‌سازی.

export const MAX_AMOUNT = 1_000_000_000_000; // سقف یک مبلغ؛ حاصل‌ضرب با وزن در محدودهٔ عدد صحیح امن می‌ماند.
export const MAX_WEIGHT = 1000;
const EXACT_SETTLE_LIMIT = 14;
/** شناسهٔ حساب مشترک سفر (کارت مادر). در دفتر مثل یک طرف حساب رفتار می‌کند، پس جمع ترازها همیشه صفر می‌ماند. */
export const FUND = '__fund__';

const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * تقسیم وزنی یک مبلغ به روش «بزرگ‌ترین باقیمانده».
 * هر نفر کفِ سهم خود را می‌گیرد و تومان‌های باقیمانده به ترتیب بیشترین باقیمانده
 * (و در تساوی، شناسهٔ کوچک‌تر) داده می‌شود. مجموع سهم‌ها همیشه دقیقاً برابر مبلغ است
 * و نتیجه به ترتیب ورودی وابسته نیست.
 * @returns {Record<string, number>} نگاشت شناسهٔ فرد به سهم
 */
export function splitAmount(amount, members) {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('مبلغ نامعتبر است');
  if (!members.length) throw new Error('فهرست افراد مشمول خالی است');
  const total = members.reduce((s, m) => s + m.weight, 0);
  if (members.some((m) => !Number.isInteger(m.weight) || m.weight < 1)) throw new Error('وزن نامعتبر است');
  const shares = {};
  const rest = [];
  let given = 0;
  for (const m of members) {
    const product = amount * m.weight;
    const base = Math.floor(product / total);
    shares[m.personId] = base;
    given += base;
    rest.push({ id: m.personId, r: product % total });
  }
  rest.sort((a, b) => b.r - a.r || byId(a.id, b.id));
  for (let i = 0; i < amount - given; i++) shares[rest[i].id] += 1;
  return shares;
}

/** مانده‌حساب هر فرد در یک سفر. هزینهٔ لغوشده و پرداخت لغوشده حساب نمی‌شوند. */
export function computeLedger(expenses, payments = []) {
  const row = {};
  const get = (id) =>
    (row[id] ??= { personId: id, paid: 0, share: 0, sent: 0, received: 0, balance: 0, expenseBalance: 0 });
  let total = 0;
  for (const e of expenses) {
    if (e.status === 'canceled') continue;
    total += e.amount;
    get(e.payerId).paid += e.amount;
    const shares = splitAmount(e.amount, e.beneficiaries);
    for (const [id, s] of Object.entries(shares)) get(id).share += s;
  }
  let paymentsTotal = 0;
  for (const p of payments) {
    if (p.status === 'canceled') continue;
    paymentsTotal += p.amount;
    get(p.fromId).sent += p.amount;
    get(p.toId).received += p.amount;
  }
  for (const r of Object.values(row)) {
    r.expenseBalance = r.paid - r.share; // فقط از هزینه‌ها
    r.balance = r.expenseBalance + r.sent - r.received; // مثبت: طلبکار، منفی: بدهکار
  }
  return { rows: row, total, paymentsTotal };
}

export const statusOf = (balance) => (balance > 0 ? 'creditor' : balance < 0 ? 'debtor' : 'settled');

function greedy(list) {
  const debtors = list.filter((x) => x.b < 0).map((x) => ({ ...x }));
  const creditors = list.filter((x) => x.b > 0).map((x) => ({ ...x }));
  const out = [];
  const order = (a, b) => Math.abs(b.b) - Math.abs(a.b) || byId(a.id, b.id);
  while (debtors.length && creditors.length) {
    debtors.sort(order);
    creditors.sort(order);
    const d = debtors[0];
    const c = creditors[0];
    const amount = Math.min(-d.b, c.b);
    out.push({ fromId: d.id, toId: c.id, amount });
    d.b += amount;
    c.b -= amount;
    if (d.b === 0) debtors.shift();
    if (c.b === 0) creditors.shift();
  }
  return out;
}

/**
 * پیشنهاد کمترین انتقال. تا ۱۴ نفرِ ناتسویه، بیشینهٔ زیرگروه‌های جمع‌صفر با برنامه‌ریزی پویا
 * پیدا می‌شود که کمینهٔ مطلق انتقال‌ها را تضمین می‌کند. بالاتر از آن، روش حریصانه به کار می‌رود
 * که درست است ولی کمینه‌بودن مطلق را تضمین نمی‌کند.
 * @param balances نگاشت شناسهٔ فرد به تراز
 */
export function suggestSettlement(balances) {
  const list = Object.entries(balances)
    .filter(([, b]) => b !== 0)
    .map(([id, b]) => ({ id, b }))
    .sort((a, b) => byId(a.id, b.id));
  if (list.reduce((s, x) => s + x.b, 0) !== 0) throw new Error('مجموع ترازها صفر نیست');
  if (list.length === 0) return [];
  if (list.length > EXACT_SETTLE_LIMIT) return greedy(list);

  const n = list.length;
  const size = 1 << n;
  const sum = new Float64Array(size);
  const best = new Int8Array(size);
  const from = new Int8Array(size);
  for (let mask = 1; mask < size; mask++) {
    const low = 31 - Math.clz32(mask & -mask);
    sum[mask] = sum[mask & (mask - 1)] + list[low].b;
    let top = -1;
    for (let i = 0; i < n; i++) {
      if (!(mask & (1 << i))) continue;
      const v = best[mask ^ (1 << i)];
      if (v > top) { top = v; from[mask] = i; }
    }
    best[mask] = top + (sum[mask] === 0 ? 1 : 0);
  }
  // بازسازی گروه‌ها: هر جا جمع پیشوند صفر شود یک گروه بسته می‌شود.
  const groups = [];
  let current = [];
  let mask = size - 1;
  while (mask) {
    if (sum[mask] === 0 && current.length) { groups.push(current); current = []; }
    const i = from[mask];
    current.push(list[i]);
    mask ^= 1 << i;
  }
  if (current.length) groups.push(current);
  return groups.flatMap(greedy).sort((a, b) => b.amount - a.amount || byId(a.fromId, b.fromId) || byId(a.toId, b.toId));
}

/**
 * «چه کسی به چه کسی پرداخت کند؟» همراه با وضعیت.
 * ماندهٔ هر ردیف از تراز فعلی می‌آید و مبلغ پرداخت‌شده از پرداخت‌های واقعی همان دو نفر.
 */
export function settlementStatus(ledger, payments = []) {
  const balances = Object.fromEntries(Object.values(ledger.rows).map((r) => [r.personId, r.balance]));
  const outstanding = suggestSettlement(balances);
  const net = {};
  for (const p of payments) {
    if (p.status === 'canceled') continue;
    net[`${p.fromId}|${p.toId}`] = (net[`${p.fromId}|${p.toId}`] || 0) + p.amount;
    net[`${p.toId}|${p.fromId}`] = (net[`${p.toId}|${p.fromId}`] || 0) - p.amount;
  }
  const rows = outstanding.map((t) => {
    const paid = Math.max(0, net[`${t.fromId}|${t.toId}`] || 0);
    return { fromId: t.fromId, toId: t.toId, paid, remaining: t.amount, total: paid + t.amount, state: paid > 0 ? 'partial' : 'unpaid' };
  });
  const seen = new Set(rows.map((r) => `${r.fromId}|${r.toId}`));
  for (const [key, v] of Object.entries(net)) {
    if (v <= 0 || seen.has(key)) continue;
    const [fromId, toId] = key.split('|');
    rows.push({ fromId, toId, paid: v, remaining: 0, total: v, state: 'paid' });
  }
  return rows;
}

export const remainingToSettle = (ledger) =>
  Object.values(ledger.rows).reduce((s, r) => s + Math.max(0, r.balance), 0);
