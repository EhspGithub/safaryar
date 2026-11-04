// مدل داده و عملیات. هر عملیات یک وضعیت جدید می‌سازد یا خطای قابل‌فهم می‌دهد،
// بنابراین عملیات ناقص هرگز به دادهٔ ذخیره‌شده نمی‌رسد.
import { MAX_AMOUNT, MAX_WEIGHT, FUND } from './finance.js';
import { norm, isoToday } from './format.js';

export const SCHEMA_VERSION = 1;
export const DEFAULT_FUND_NAME = 'کارت مادر';
export const fundName = (trip) => trip?.fundName || DEFAULT_FUND_NAME;
export const STATUS = { planned: 'برنامه‌ریزی‌شده', active: 'در حال انجام', done: 'پایان‌یافته', canceled: 'لغوشده' };
const CATS = ['خوراکی و نوشیدنی','حمل‌ونقل و کرایه','اقامت و اجاره','تجهیزات و لوازم','تفریح و ورودی اماکن','سوخت و خودرو','خریدهای عمومی','سایر هزینه‌ها'];
export const STARTER_ITEMS = [['چادر',1],['زیرانداز',2],['چراغ',2],['جعبه کمک‌های اولیه',1],['آب معدنی',12],['لیوان',6],['ظروف غذا',6],['وسایل پخت‌وپز',1],
  ...['کارت ملی و مدارک شناسایی','کارت بانکی و مقداری پول نقد','گواهینامه و مدارک خودرو','موبایل و شارژر','پاوربانک و کابل شارژ',
    'لباس زیر','جوراب','لباس راحتی برای خواب','لباس اضافه','کاپشن یا لباس گرم','کفش راحتی و دمپایی',
    'مسواک و خمیردندان','شامپو و شوینده کوچک','دئودورانت و عطر','شانه یا برس','دستمال کاغذی','دستمال مرطوب ماشین','حوله کوچک','کرم مرطوب‌کننده','ضدآفتاب',
    'داروهای مصرفی شخصی','استامینوفن','داروی ضدحساسیت','چسب زخم',
    'چراغ قوه','عینک طبی یا آفتابی','هندزفری','کیسه برای لباس‌های کثیف','بطری آب'].map((name) => [name, 1])];

export class ValidationError extends Error {
  constructor(message, field) { super(message); this.field = field; this.validation = true; }
}
const fail = (m, f) => { throw new ValidationError(m, f); };
let counter = 0;
export const newId = (p) => `${p}_${Date.now().toString(36)}${(counter++ % 1296).toString(36).padStart(2, '0')}${Math.random().toString(36).slice(2, 6)}`;

export function emptyState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    people: [], items: [], trips: [], expenses: [], payments: [],
    categories: CATS.map((name, i) => ({ id: `cat_${i + 1}`, name, active: true })),
  };
}

/** بررسی ساختار و ارتقای نسخهٔ داده هنگام بارگذاری یا بازیابی پشتیبان */
export function migrate(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.trips) || !Array.isArray(raw.people) || !Array.isArray(raw.expenses)) {
    throw new Error('این فایل، پشتیبان معتبر سفریار نیست');
  }
  if ((raw.schemaVersion || 0) > SCHEMA_VERSION) throw new Error('این پشتیبان با نسخهٔ جدیدتری ساخته شده؛ ابتدا برنامه را به‌روز کنید');
  return { ...emptyState(), ...raw, schemaVersion: SCHEMA_VERSION };
}

const text = (v) => String(v ?? '').trim();
const req = (v, msg, f) => text(v) || fail(msg, f);
function amountOf(v) {
  if (!Number.isSafeInteger(v) || v <= 0) fail('مبلغ باید عددی بزرگ‌تر از صفر باشد', 'amount');
  if (v > MAX_AMOUNT) fail('مبلغ بیش از حد مجاز است', 'amount');
  return v;
}
function positiveInt(v, msg, f, max = MAX_WEIGHT) {
  if (!Number.isInteger(v) || v < 1 || v > max) fail(msg, f);
  return v;
}
const replace = (list, item) => list.map((x) => (x.id === item.id ? item : x));
const must = (x, msg) => x || fail(msg);

// ---------- افراد
export function findDuplicatePerson(s, input, exceptId) {
  const key = norm(`${input.firstName} ${input.lastName}`);
  return s.people.find((p) => p.id !== exceptId && norm(`${p.firstName} ${p.lastName}`) === key);
}
export function savePerson(s, input, now = Date.now()) {
  const firstName = req(input.firstName, 'نام را وارد کنید', 'firstName');
  const lastName = req(input.lastName, 'نام خانوادگی را وارد کنید', 'lastName');
  const weight = positiveInt(input.weight, 'تعداد افراد تحت مسئولیت باید عدد صحیح ۱ یا بیشتر باشد', 'weight');
  const notes = text(input.notes);
  if (input.id) {
    const old = must(s.people.find((p) => p.id === input.id), 'این فرد پیدا نشد');
    return { ...s, people: replace(s.people, { ...old, firstName, lastName, weight, notes, updatedAt: now }) };
  }
  return { ...s, people: [...s.people, { id: newId('p'), firstName, lastName, weight, notes, active: true, createdAt: now }] };
}
export const setPersonActive = (s, id, active) => ({ ...s, people: s.people.map((p) => (p.id === id ? { ...p, active } : p)) });

// ---------- وسایل
export function saveItem(s, input) {
  const name = req(input.name, 'نام وسیله را وارد کنید', 'name');
  const defaultQty = positiveInt(input.defaultQty, 'تعداد پیش‌فرض باید عدد صحیح ۱ یا بیشتر باشد', 'defaultQty', 100000);
  const dup = s.items.find((i) => i.id !== input.id && norm(i.name) === norm(name));
  if (dup) fail('وسیله‌ای با این نام قبلاً ثبت شده است', 'name');
  if (input.id) return { ...s, items: s.items.map((i) => (i.id === input.id ? { ...i, name, defaultQty } : i)) };
  return { ...s, items: [...s.items, { id: newId('i'), name, defaultQty, active: true }] };
}
export const itemInUse = (s, id) => s.trips.some((t) => t.items.some((x) => x.itemId === id));
export function removeItem(s, id) {
  if (itemInUse(s, id)) return { ...s, items: s.items.map((i) => (i.id === id ? { ...i, active: false } : i)) };
  return { ...s, items: s.items.filter((i) => i.id !== id) };
}
export const setItemActive = (s, id, active) => ({ ...s, items: s.items.map((i) => (i.id === id ? { ...i, active } : i)) });
export function addStarterItems(s) {
  let next = s;
  for (const [name, defaultQty] of STARTER_ITEMS) {
    if (!next.items.some((i) => norm(i.name) === norm(name))) next = saveItem(next, { name, defaultQty });
  }
  return next;
}

/** فهرست آماده یک بار به داده اضافه می‌شود تا وسیله‌ای که کاربر حذف کرده دوباره برنگردد. */
export function seedItems(s) {
  return s.itemsSeeded ? s : { ...addStarterItems(s), itemsSeeded: true };
}

// ---------- دسته‌بندی
export function saveCategory(s, input) {
  const name = req(input.name, 'نام دسته را وارد کنید', 'name');
  if (s.categories.some((c) => c.id !== input.id && norm(c.name) === norm(name))) fail('این دسته قبلاً وجود دارد', 'name');
  if (input.id) return { ...s, categories: s.categories.map((c) => (c.id === input.id ? { ...c, name } : c)) };
  return { ...s, categories: [...s.categories, { id: newId('c'), name, active: true }] };
}
export const setCategoryActive = (s, id, active) => ({ ...s, categories: s.categories.map((c) => (c.id === id ? { ...c, active } : c)) });

// ---------- سفر
export function saveTrip(s, input, now = Date.now()) {
  const name = req(input.name, 'نام سفر را وارد کنید', 'name');
  const destination = req(input.destination, 'مقصد را وارد کنید', 'destination');
  if (!input.startDate) fail('تاریخ شروع را انتخاب کنید', 'startDate');
  if (input.endDate && input.endDate < input.startDate) fail('تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد', 'endDate');
  const data = { name, destination, startDate: input.startDate, endDate: input.endDate || '', notes: text(input.notes) };
  if (input.id) {
    const old = must(s.trips.find((t) => t.id === input.id), 'این سفر پیدا نشد');
    return { ...s, trips: replace(s.trips, { ...old, ...data, updatedAt: now }) };
  }
  return { ...s, trips: [...s.trips, { id: input.newId || newId('t'), ...data, status: 'planned', participants: [], items: [], createdAt: now }] };
}
export function setFundName(s, tripId, name) {
  const fundNameValue = req(name, 'نام کارت را وارد کنید', 'fundName');
  return { ...s, trips: s.trips.map((t) => (t.id === tripId ? { ...t, fundName: fundNameValue } : t)) };
}
export function setTripStatus(s, id, status) {
  if (!STATUS[status]) fail('وضعیت نامعتبر است');
  return { ...s, trips: s.trips.map((t) => (t.id === id ? { ...t, status } : t)) };
}
/** حذف کامل سفر همراه با هزینه‌ها و پرداخت‌های همان سفر؛ افراد و تعریف وسایل دست‌نخورده می‌مانند. */
export function deleteTrip(s, id) {
  return { ...s, trips: s.trips.filter((t) => t.id !== id), expenses: s.expenses.filter((e) => e.tripId !== id), payments: s.payments.filter((p) => p.tripId !== id) };
}
const DAY = 86400000;
const days = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;
/** فاصلهٔ سفر تا امروز به روز؛ اگر امروز در بازهٔ سفر باشد صفر است. */
function tripDistance(t, today) {
  const end = t.endDate || t.startDate;
  if (today >= t.startDate && today <= end) return 0;
  return Math.abs(days(t.startDate) - days(today));
}
const STATUS_RANK = { active: 0, planned: 1, done: 2, canceled: 3 };
/** ترتیب نمایش: سفر در جریان، بعد برنامه‌ریزی‌شده با شروع نزدیک‌تر، بعد پایان‌یافته و لغوشده. */
export function sortTrips(trips, today = isoToday()) {
  return [...trips].sort((a, b) =>
    STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
    tripDistance(a, today) - tripDistance(b, today) ||
    b.startDate.localeCompare(a.startDate));
}
/** سفر پیش‌فرض همهٔ منوها؛ سفر لغوشده فقط وقتی انتخاب می‌شود که سفر دیگری نباشد. */
export const defaultTrip = (trips, today) => sortTrips(trips, today)[0];

const tripOf = (s, id) => must(s.trips.find((t) => t.id === id), 'این سفر پیدا نشد');
const patchTrip = (s, t) => ({ ...s, trips: replace(s.trips, t) });

export function addParticipants(s, tripId, personIds) {
  const t = tripOf(s, tripId);
  const parts = [...t.participants];
  for (const pid of personIds) {
    const p = must(s.people.find((x) => x.id === pid), 'این فرد پیدا نشد');
    const i = parts.findIndex((x) => x.personId === pid);
    if (i >= 0) {
      if (parts[i].left) parts[i] = { ...parts[i], left: false };
      else fail(`${p.firstName} ${p.lastName} قبلاً به این سفر اضافه شده است`);
      continue;
    }
    if (!p.active) fail('فرد غیرفعال را نمی‌توان به سفر اضافه کرد');
    parts.push({ personId: pid, weight: p.weight }); // وزن هنگام پیوستن ثابت می‌شود
  }
  return patchTrip(s, { ...t, participants: parts });
}
export const hasFinancialRecord = (s, tripId, personId) =>
  s.expenses.some((e) => e.tripId === tripId && (e.payerId === personId || e.beneficiaries.some((b) => b.personId === personId))) ||
  s.payments.some((p) => p.tripId === tripId && (p.fromId === personId || p.toId === personId));
/** فرد دارای سابقهٔ مالی از فهرست انتخاب خارج می‌شود ولی سوابقش دست‌نخورده می‌ماند. */
export function removeParticipant(s, tripId, personId) {
  const t = tripOf(s, tripId);
  const parts = hasFinancialRecord(s, tripId, personId)
    ? t.participants.map((x) => (x.personId === personId ? { ...x, left: true } : x))
    : t.participants.filter((x) => x.personId !== personId);
  return patchTrip(s, { ...t, participants: parts });
}
/** تغییر وزن فقط برای هزینه‌های جدید این سفر؛ هزینه‌های ثبت‌شده وزن خود را دارند. */
export function setParticipantWeight(s, tripId, personId, weight) {
  const t = tripOf(s, tripId);
  positiveInt(weight, 'تعداد افراد تحت مسئولیت باید عدد صحیح ۱ یا بیشتر باشد');
  return patchTrip(s, { ...t, participants: t.participants.map((x) => (x.personId === personId ? { ...x, weight } : x)) });
}

export function addTripItems(s, tripId, itemIds) {
  const t = tripOf(s, tripId);
  const items = [...t.items];
  for (const itemId of itemIds) {
    if (items.some((x) => x.itemId === itemId)) continue;
    const it = must(s.items.find((x) => x.id === itemId), 'این وسیله پیدا نشد');
    items.push({ id: newId('ti'), itemId, name: it.name, qty: it.defaultQty, acquired: false });
  }
  return patchTrip(s, { ...t, items });
}
export function updateTripItem(s, tripId, rowId, patch) {
  const t = tripOf(s, tripId);
  if (patch.qty !== undefined) positiveInt(patch.qty, 'تعداد باید عدد صحیح ۱ یا بیشتر باشد', 'qty', 100000);
  return patchTrip(s, { ...t, items: t.items.map((x) => (x.id === rowId ? { ...x, ...patch } : x)) });
}
export function removeTripItem(s, tripId, rowId) {
  const t = tripOf(s, tripId);
  return patchTrip(s, { ...t, items: t.items.filter((x) => x.id !== rowId) });
}

// ---------- هزینه
export function saveExpense(s, input, now = Date.now()) {
  const t = must(s.trips.find((x) => x.id === input.tripId), 'سفر را انتخاب کنید');
  const title = req(input.title, 'عنوان هزینه را وارد کنید', 'title');
  const amount = amountOf(input.amount);
  if (!s.categories.some((c) => c.id === input.categoryId)) fail('دسته‌بندی را انتخاب کنید', 'categoryId');
  if (!input.date) fail('تاریخ انجام هزینه را انتخاب کنید', 'date');
  const old = input.id ? must(s.expenses.find((e) => e.id === input.id), 'این هزینه پیدا نشد') : null;
  const isMember = (id) => t.participants.some((p) => p.personId === id && !p.left);
  const wasIn = (id) => old && (old.payerId === id || old.beneficiaries.some((b) => b.personId === id));
  if (!input.payerId) fail('پرداخت‌کننده را انتخاب کنید', 'payerId');
  if (input.payerId !== FUND && !isMember(input.payerId) && !wasIn(input.payerId)) fail('پرداخت‌کننده باید از شرکت‌کنندگان سفر باشد', 'payerId');
  const ids = [...new Set(input.beneficiaryIds || [])];
  if (!ids.length) fail('دست‌کم یک نفر را برای این هزینه انتخاب کنید', 'beneficiaries');
  const beneficiaries = ids.map((personId) => {
    const prev = old?.beneficiaries.find((b) => b.personId === personId);
    if (prev) return prev; // وزن قبلی هزینه حفظ می‌شود
    const part = t.participants.find((p) => p.personId === personId && !p.left);
    if (!part) fail('فرد انتخاب‌شده عضو این سفر نیست', 'beneficiaries');
    return { personId, weight: part.weight };
  });
  const data = { tripId: t.id, title, categoryId: input.categoryId, amount, payerId: input.payerId, date: input.date, beneficiaries, notes: text(input.notes) };
  if (old) return { ...s, expenses: replace(s.expenses, { ...old, ...data, updatedAt: now }) };
  return { ...s, expenses: [...s.expenses, { id: newId('e'), ...data, status: 'active', createdAt: now }] };
}
export const setExpenseStatus = (s, id, status, now = Date.now()) =>
  ({ ...s, expenses: s.expenses.map((e) => (e.id === id ? { ...e, status, updatedAt: now } : e)) });

// ---------- پرداخت تسویه
export function findDuplicatePayment(s, input) {
  return s.payments.find((p) => p.status !== 'canceled' && p.id !== input.id && p.tripId === input.tripId && p.fromId === input.fromId && p.toId === input.toId && p.amount === input.amount && p.date === input.date);
}
export function savePayment(s, input, now = Date.now()) {
  const t = must(s.trips.find((x) => x.id === input.tripId), 'سفر را انتخاب کنید');
  if (!input.fromId) fail('پرداخت‌کننده را انتخاب کنید', 'fromId');
  if (!input.toId) fail('دریافت‌کننده را انتخاب کنید', 'toId');
  if (input.fromId === input.toId) fail('پرداخت به خود ممکن نیست', 'toId');
  const inTrip = (id) => id === FUND || t.participants.some((p) => p.personId === id);
  if (!inTrip(input.fromId) || !inTrip(input.toId)) fail('طرفین پرداخت باید از شرکت‌کنندگان سفر باشند');
  const amount = amountOf(input.amount);
  if (!input.date) fail('تاریخ پرداخت را انتخاب کنید', 'date');
  const data = { tripId: t.id, fromId: input.fromId, toId: input.toId, amount, date: input.date, notes: text(input.notes) };
  if (input.id) return { ...s, payments: s.payments.map((p) => (p.id === input.id ? { ...p, ...data, updatedAt: now } : p)) };
  return { ...s, payments: [...s.payments, { id: newId('pay'), ...data, status: 'active', createdAt: now }] };
}
export const setPaymentStatus = (s, id, status) => ({ ...s, payments: s.payments.map((p) => (p.id === id ? { ...p, status } : p)) });

export const tripExpenses = (s, id) => s.expenses.filter((e) => e.tripId === id);
export const tripPayments = (s, id) => s.payments.filter((p) => p.tripId === id);
