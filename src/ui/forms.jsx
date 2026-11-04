import { h } from 'preact';
import { useState, useRef, useMemo } from 'preact/hooks';
import { useApp, Sheet, Field, Text, Area, Select, MoneyInput, Stepper, Check2, Chip, DateField, useOnce, useErrors, Empty } from './kit.jsx';
import * as M from '../core/model.js';
import { splitAmount, FUND } from '../core/finance.js';
import { fullName, isoToday, money, num, norm, toFa, jDate, jDateTime } from '../core/format.js';
import { Search, Users, Package } from 'lucide-preact';

const members = (state, trip) => trip.participants.filter((p) => !p.left).map((p) => ({ ...p, person: state.people.find((x) => x.id === p.personId) }));

export function PersonForm({ id, onClose, onSaved }) {
  const { state, act, toast, open } = useApp();
  const old = state.people.find((p) => p.id === id);
  const [f, setF] = useState(old ? { ...old } : { firstName: '', lastName: '', weight: 1, notes: '' });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const e = useErrors(); const once = useOnce();
  const commit = () => e.guard(() => {
    const next = act((s) => M.savePerson(s, { ...f, weight: Number(f.weight) }));
    toast(old ? 'تغییرات فرد ذخیره شد' : 'فرد ثبت شد');
    onClose();
    if (!old) onSaved?.(next.people[next.people.length - 1]);
  });
  const submit = once(() => {
    const dup = e.guard(() => { if (f.firstName.trim() && f.lastName.trim()) return M.findDuplicatePerson(state, f, id); });
    if (dup) open('confirm', { title: 'این نام قبلاً ثبت شده است', body: `${fullName(dup)} در فهرست افراد وجود دارد. اگر فرد دیگری با همین نام است، ثبت را ادامه دهید.`, action: 'ثبت فرد جدید', onYes: commit });
    else commit();
  });
  const weightChanged = old && Number(f.weight) !== old.weight;
  return (
    <Sheet title={old ? 'ویرایش فرد' : 'ثبت فرد'} onClose={onClose} footer={<button class="btn primary wide" onClick={submit}>{old ? 'ذخیره تغییرات' : 'ثبت فرد'}</button>}>
      <Field label="نام" id="firstName" error={e.of('firstName')}><Text name="firstName" value={f.firstName} onInput={set('firstName')} /></Field>
      <Field label="نام خانوادگی" id="lastName" error={e.of('lastName')}><Text name="lastName" value={f.lastName} onInput={set('lastName')} /></Field>
      <Field label="تعداد افراد تحت مسئولیت" id="weight" error={e.of('weight')}
        hint={weightChanged ? 'این تغییر از سفرهای بعدی اثر دارد؛ سهم هزینه‌ها و سفرهای ثبت‌شده عوض نمی‌شود.' : 'فردی با تعداد ۲، در شرایط یکسان دو سهم از هزینه می‌گیرد.'}>
        <Stepper label="تعداد افراد تحت مسئولیت" value={f.weight} onChange={set('weight')} />
      </Field>
      <Field label="توضیحات (اختیاری)" id="notes"><Area value={f.notes} onInput={set('notes')} /></Field>
    </Sheet>
  );
}

export function ItemForm({ id, onClose }) {
  const { state, act, toast } = useApp();
  const old = state.items.find((p) => p.id === id);
  const [f, setF] = useState(old ? { ...old } : { name: '', defaultQty: 1 });
  const e = useErrors(); const once = useOnce();
  const submit = once(() => e.guard(() => {
    act((s) => M.saveItem(s, { ...f, defaultQty: Number(f.defaultQty) }));
    toast(old ? 'تغییرات وسیله ذخیره شد' : 'وسیله ثبت شد'); onClose();
  }));
  return (
    <Sheet title={old ? 'ویرایش وسیله' : 'افزودن وسیله'} onClose={onClose} footer={<button class="btn primary wide" onClick={submit}>{old ? 'ذخیره تغییرات' : 'افزودن وسیله'}</button>}>
      <Field label="نام وسیله" id="name" error={e.of('name')}><Text name="itemName" value={f.name} onInput={(v) => setF({ ...f, name: v })} /></Field>
      <Field label="تعداد پیش‌فرض" id="defaultQty" error={e.of('defaultQty')}><Stepper label="تعداد پیش‌فرض" max={100000} value={f.defaultQty} onChange={(v) => setF({ ...f, defaultQty: v })} /></Field>
    </Sheet>
  );
}

export function TripForm({ id, onClose, onSaved }) {
  const { state, act, toast } = useApp();
  const old = state.trips.find((p) => p.id === id);
  const [f, setF] = useState(old ? { ...old } : { name: '', destination: '', startDate: isoToday(), endDate: '', notes: '' });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const e = useErrors(); const once = useOnce();
  const submit = once(() => e.guard(() => {
    const newId = old ? undefined : M.newId('t');
    act((s) => M.saveTrip(s, { ...f, newId }));
    toast(old ? 'تغییرات سفر ذخیره شد' : 'سفر ساخته شد'); onClose();
    if (!old) onSaved?.(newId);
  }));
  return (
    <Sheet title={old ? 'ویرایش سفر' : 'سفر جدید'} onClose={onClose} footer={<button class="btn primary wide" onClick={submit}>{old ? 'ذخیره تغییرات' : 'ساختن سفر'}</button>}>
      <Field label="نام سفر" id="name" error={e.of('name')}><Text name="tripName" value={f.name} onInput={set('name')} /></Field>
      <Field label="مقصد" id="destination" error={e.of('destination')}><Text name="destination" value={f.destination} onInput={set('destination')} /></Field>
      <div class="two">
        <Field label="تاریخ شروع" id="startDate" error={e.of('startDate')}><DateField value={f.startDate} onChange={set('startDate')} /></Field>
        <Field label="تاریخ پایان (اختیاری)" id="endDate" error={e.of('endDate')}><DateField value={f.endDate} onChange={set('endDate')} clearable placeholder="انتخاب" /></Field>
      </div>
      <Field label="توضیحات (اختیاری)" id="notes"><Area value={f.notes} onInput={set('notes')} /></Field>
    </Sheet>
  );
}

export function ParticipantPicker({ tripId, onClose }) {
  const { state, act, toast, open } = useApp();
  const trip = state.trips.find((t) => t.id === tripId);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState([]);
  const e = useErrors(); const once = useOnce();
  const already = (id) => trip.participants.some((p) => p.personId === id && !p.left);
  const list = state.people.filter((p) => p.active && !already(p.id) && norm(fullName(p)).includes(norm(q)));
  const totalW = sel.reduce((s, id) => s + state.people.find((p) => p.id === id).weight, 0);
  const submit = once(() => e.guard(() => {
    act((s) => M.addParticipants(s, tripId, sel));
    toast(`${toFa(sel.length)} نفر به سفر اضافه شد`); onClose();
  }));
  const noneLeft = !state.people.some((p) => p.active && !already(p.id));
  return (
    <Sheet tall title="افزودن فرد به سفر" onClose={onClose} footer={
      <div class="foot-row">
        <button class="btn ghost" onClick={() => open('person', { onSaved: (p) => setSel((x) => [...x, p.id]) })}>ثبت فرد جدید</button>
        <button class="btn primary grow" disabled={!sel.length} onClick={submit}>افزودن {sel.length ? `${toFa(sel.length)} نفر (${toFa(totalW)} سهم)` : ''}</button>
      </div>}>
      {noneLeft ? <Empty icon={Users} title="فرد دیگری برای افزودن نیست" body="اول فرد جدیدی ثبت کنید؛ بعد می‌توانید او را به سفر اضافه کنید." /> : <>
        <div class="search"><Search size={18} /><input aria-label="جست‌وجوی افراد" placeholder="جست‌وجوی نام" value={q} onInput={(ev) => setQ(ev.currentTarget.value)} /></div>
        {list.map((p) => (
          <Check2 key={p.id} on={sel.includes(p.id)} side={`${toFa(p.weight)} سهم`}
            onClick={() => setSel((x) => (x.includes(p.id) ? x.filter((i) => i !== p.id) : [...x, p.id]))}>{fullName(p)}</Check2>
        ))}
      </>}
    </Sheet>
  );
}

export function TripItemsPicker({ tripId, onClose }) {
  const { state, act, toast, open } = useApp();
  const trip = state.trips.find((t) => t.id === tripId);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState([]);
  const e = useErrors(); const once = useOnce();
  const list = state.items.filter((i) => i.active && !trip.items.some((x) => x.itemId === i.id) && norm(i.name).includes(norm(q)));
  const submit = once(() => e.guard(() => { act((s) => M.addTripItems(s, tripId, sel)); toast('وسایل به سفر اضافه شد'); onClose(); }));
  return (
    <Sheet tall title="افزودن وسیله به سفر" onClose={onClose} footer={
      <div class="foot-row">
        <button class="btn ghost" onClick={() => open('item', {})}>تعریف وسیله</button>
        <button class="btn primary grow" disabled={!sel.length} onClick={submit}>افزودن {sel.length ? toFa(sel.length) : ''} وسیله</button>
      </div>}>
      {!state.items.some((i) => i.active) ? <Empty icon={Package} title="هنوز وسیله‌ای تعریف نشده" body="فهرست وسایل را از بخش وسایل بسازید یا همین‌جا وسیله‌ای تعریف کنید." action="افزودن وسایل پیشنهادی" onAction={() => act((s) => M.addStarterItems(s))} /> : <>
        <div class="search"><Search size={18} /><input aria-label="جست‌وجوی وسایل" placeholder="جست‌وجوی وسیله" value={q} onInput={(ev) => setQ(ev.currentTarget.value)} /></div>
        {list.length === 0 && <p class="note">وسیلهٔ دیگری برای افزودن نیست.</p>}
        {list.map((i) => <Check2 key={i.id} on={sel.includes(i.id)} side={`${toFa(i.defaultQty)} عدد`} onClick={() => setSel((x) => (x.includes(i.id) ? x.filter((k) => k !== i.id) : [...x, i.id]))}>{i.name}</Check2>)}
      </>}
    </Sheet>
  );
}

const usableTrips = (state) => M.sortTrips(state.trips.filter((t) => t.status !== 'canceled'));

export function ExpenseForm({ id, tripId, onClose }) {
  const { state, act, toast, open, memo } = useApp();
  const old = state.expenses.find((x) => x.id === id);
  const trips = usableTrips(state);
  const defaultTrip = tripId || trips[0]?.id || '';
  const fresh = () => ({ title: '', amount: '', date: isoToday(), notes: '', mode: 'all', picked: [] });
  const [f, setF] = useState(old
    ? { tripId: old.tripId, title: old.title, amount: old.amount, categoryId: old.categoryId, payerId: old.payerId, date: old.date, notes: old.notes, mode: 'some', picked: old.beneficiaries.map((b) => b.personId) }
    : { ...fresh(), tripId: defaultTrip, categoryId: memo.current.categoryId || 'cat_1', payerId: memo.current.tripId === defaultTrip ? memo.current.payerId || '' : '' });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const titleRef = useRef();
  const e = useErrors(); const once = useOnce();
  const trip = state.trips.find((t) => t.id === f.tripId);
  const list = trip ? members(state, trip) : [];
  // هنگام ویرایش، فردی که از سفر خارج شده ولی در این هزینه بوده هم در فهرست می‌ماند.
  const extras = old ? old.beneficiaries.filter((b) => !list.some((m) => m.personId === b.personId)).map((b) => ({ ...b, person: state.people.find((p) => p.id === b.personId), left: true })) : [];
  const shown = [...list, ...extras];
  const ids = f.mode === 'all' ? list.map((m) => m.personId) : f.picked;
  const weights = shown.filter((m) => ids.includes(m.personId)).map((m) => ({ personId: m.personId, weight: old?.beneficiaries.find((b) => b.personId === m.personId)?.weight ?? m.weight }));
  const shares = useMemo(() => {
    const n = Number(f.amount);
    return Number.isSafeInteger(n) && n > 0 && weights.length ? splitAmount(n, weights) : {};
  }, [f.amount, weights.map((w) => w.personId + w.weight).join()]);
  const payers = f.payerId === FUND || shown.some((m) => m.personId === f.payerId) || !old ? shown : [...shown, { personId: old.payerId, person: state.people.find((p) => p.id === old.payerId) }];
  const categories = state.categories.filter((c) => c.active || c.id === f.categoryId);

  const save = (again) => e.guard(() => {
    act((s) => M.saveExpense(s, { ...f, id, amount: Number(f.amount), beneficiaryIds: ids }));
    memo.current = { tripId: f.tripId, categoryId: f.categoryId, payerId: f.payerId };
    if (again) {
      toast('هزینه ثبت شد؛ هزینهٔ بعدی را وارد کنید');
      setF((x) => ({ ...x, ...fresh(), date: x.date }));
      setTimeout(() => titleRef.current?.focus(), 30);
    } else { toast(old ? 'تغییرات هزینه ذخیره شد' : 'هزینه ثبت شد'); onClose(); }
  });
  if (!trips.length && !old) {
    return <Sheet title="ثبت هزینه" onClose={onClose}><Empty title="برای ثبت هزینه اول یک سفر بسازید" body="هر هزینه به یک سفر تعلق دارد." action="سفر جدید" onAction={() => { onClose(); open('trip', {}); }} /></Sheet>;
  }
  return (
    <Sheet tall title={old ? 'ویرایش هزینه' : 'ثبت هزینه'} onClose={onClose} footer={old
      ? <button class="btn primary wide" onClick={once(() => save(false))}>ذخیره تغییرات</button>
      : <div class="foot-row"><button class="btn ghost" onClick={once(() => save(false))}>ثبت و بستن</button><button class="btn primary grow" onClick={once(() => save(true))}>ثبت و هزینه بعدی</button></div>}>
      {!old && (
        <Field label="سفر" id="tripId"><Select name="tripId" value={f.tripId} onChange={(v) => setF((x) => ({ ...x, tripId: v, payerId: '', mode: 'all', picked: [] }))}>
          {trips.map((t) => <option value={t.id}>{t.name}</option>)}
        </Select></Field>
      )}
      <Field label="عنوان هزینه" id="title" error={e.of('title')}><input ref={titleRef} class="input" name="title" autocomplete="off" value={f.title} onInput={(ev) => set('title')(ev.currentTarget.value)} /></Field>
      <Field label="مبلغ" id="amount" error={e.of('amount')}><MoneyInput name="amount" value={f.amount} onChange={set('amount')} /></Field>
      <Field label="دسته‌بندی" id="categoryId" error={e.of('categoryId')}><Select name="categoryId" value={f.categoryId} onChange={set('categoryId')}>
        {categories.map((c) => <option value={c.id}>{c.name}</option>)}
      </Select></Field>
      {list.length === 0 && !old ? (
        <div class="callout"><p>این سفر هنوز شرکت‌کننده ندارد.</p><button class="btn small" onClick={() => open('participants', { tripId: f.tripId })}>افزودن فرد به سفر</button></div>
      ) : <>
        <Field label="چه کسی پرداخت کرده؟" id="payerId" error={e.of('payerId')}>
          <div class="chips"><Chip on={f.payerId === FUND} data-payer="fund" onClick={() => set('payerId')(FUND)}>{M.fundName(trip)}</Chip>{payers.map((m) => <Chip key={m.personId} on={f.payerId === m.personId} data-payer={m.person?.firstName} onClick={() => set('payerId')(m.personId)}>{fullName(m.person)}</Chip>)}</div>
        </Field>
        <Field label="این هزینه مربوط به چه افرادی است؟" id="beneficiaries" error={e.of('beneficiaries')}>
          <div class="seg" role="radiogroup">
            <button type="button" role="radio" aria-checked={f.mode === 'all'} class={f.mode === 'all' ? 'on' : ''} onClick={() => setF((x) => ({ ...x, mode: 'all' }))}>همه افراد سفر</button>
            <button type="button" role="radio" aria-checked={f.mode === 'some'} class={f.mode === 'some' ? 'on' : ''} onClick={() => setF((x) => ({ ...x, mode: 'some', picked: x.mode === 'all' ? [] : x.picked }))}>افراد مشخص</button>
          </div>
          <div class="ben-list">
            {shown.map((m) => {
              const on = ids.includes(m.personId);
              return (
                <Check2 key={m.personId} on={on} disabled={f.mode === 'all'} side={on && shares[m.personId] !== undefined ? num(shares[m.personId]) : null}
                  onClick={() => setF((x) => ({ ...x, picked: x.picked.includes(m.personId) ? x.picked.filter((i) => i !== m.personId) : [...x.picked, m.personId] }))}>
                  {fullName(m.person)}{m.weight > 1 ? <small> ({toFa(m.weight)} سهم)</small> : null}
                </Check2>
              );
            })}
          </div>
          <p class="field-hint">{toFa(ids.length)} نفر انتخاب شده، {toFa(weights.reduce((s, w) => s + w.weight, 0))} سهم</p>
        </Field>
      </>}
      <Field label="تاریخ انجام هزینه" id="date" error={e.of('date')}><DateField value={f.date} onChange={set('date')} /></Field>
      <Field label="توضیحات (اختیاری)" id="notes"><Area value={f.notes} onInput={set('notes')} /></Field>
    </Sheet>
  );
}

export function ExpenseView({ id, onClose }) {
  const { state, act, toast, open } = useApp();
  const x = state.expenses.find((e) => e.id === id);
  if (!x) return null;
  const name = (pid) => (pid === FUND ? M.fundName(state.trips.find((t) => t.id === x.tripId)) : fullName(state.people.find((p) => p.id === pid)));
  const shares = splitAmount(x.amount, x.beneficiaries);
  const canceled = x.status === 'canceled';
  const toggle = () => {
    if (canceled) { act((s) => M.setExpenseStatus(s, id, 'active')); toast('هزینه بازگردانده شد'); return; }
    open('confirm', { title: 'این هزینه لغو شود؟', body: 'هزینهٔ لغوشده در محاسبات نمی‌آید ولی سابقه‌اش می‌ماند و می‌توانید بازش گردانید.', action: 'لغو هزینه', danger: true, onYes: () => { act((s) => M.setExpenseStatus(s, id, 'canceled')); toast('هزینه لغو شد'); } });
  };
  return (
    <Sheet title={x.title} onClose={onClose} footer={<div class="foot-row">
      <button class={`btn ${canceled ? 'ghost' : 'danger-ghost'}`} onClick={toggle}>{canceled ? 'بازگرداندن هزینه' : 'لغو هزینه'}</button>
      <button class="btn primary grow" onClick={() => { onClose(); open('expense', { id }); }}>ویرایش هزینه</button>
    </div>}>
      <p class="view-amount">{money(x.amount)}{canceled && <span class="exp-flag"> لغوشده</span>}</p>
      <dl class="facts">
        <div><dt>سفر</dt><dd>{state.trips.find((t) => t.id === x.tripId)?.name}</dd></div>
        <div><dt>پرداخت‌کننده</dt><dd>{name(x.payerId)}</dd></div>
        <div><dt>دسته‌بندی</dt><dd>{state.categories.find((c) => c.id === x.categoryId)?.name}</dd></div>
        <div><dt>تاریخ انجام</dt><dd>{jDate(x.date)}</dd></div>
        <div><dt>زمان ثبت</dt><dd>{jDateTime(x.createdAt)}</dd></div>
        {x.notes && <div><dt>توضیحات</dt><dd>{x.notes}</dd></div>}
      </dl>
      <h3 class="sub">سهم افراد مشمول</h3>
      <ul class="rows">{x.beneficiaries.map((b) => <li key={b.personId} class="row-top"><span>{name(b.personId)}{b.weight > 1 ? ` (${toFa(b.weight)} سهم)` : ''}</span><b>{num(shares[b.personId])}</b></li>)}</ul>
    </Sheet>
  );
}

export function PaymentForm({ id, tripId, fromId, toId, amount, fund, onClose }) {
  const { state, act, toast, open } = useApp();
  const old = state.payments.find((p) => p.id === id);
  const tid = old?.tripId || tripId;
  const trip = state.trips.find((t) => t.id === tid);
  // fund: «in» واریز فرد به کارت، «out» برگشت از کارت به فرد
  const mode = old ? (old.toId === FUND ? 'in' : old.fromId === FUND ? 'out' : null) : fund || null;
  const [f, setF] = useState(old ? { ...old } : { tripId: tid, fromId: mode === 'out' ? FUND : fromId || '', toId: mode === 'in' ? FUND : toId || '', amount: amount || '', date: isoToday(), notes: '' });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const e = useErrors(); const once = useOnce();
  const list = trip.participants.map((p) => ({ ...p, person: state.people.find((x) => x.id === p.personId) }));
  const cardName = M.fundName(trip);
  const verb = mode === 'in' ? 'واریز' : mode === 'out' ? 'برگشت' : 'پرداخت';
  const commit = () => e.guard(() => {
    act((s) => M.savePayment(s, { ...f, amount: Number(f.amount) }));
    toast(old ? `تغییرات ${verb} ذخیره شد` : `${verb} ثبت شد`); onClose();
  });
  const submit = once(() => {
    if (!old && M.findDuplicatePayment(state, { ...f, amount: Number(f.amount) })) {
      open('confirm', { title: `${verb} مشابهی ثبت شده است`, body: `همین مبلغ در همین تاریخ قبلاً ثبت شده. اگر ${verb} جداگانه‌ای است، ثبت را ادامه دهید.`, action: 'ثبت دوباره', onYes: commit });
    } else commit();
  });
  const personSelect = (label, key, name) => (
    <Field label={label} id={key} error={e.of(key)}><Select name={name} value={f[key]} onChange={set(key)}><option value="">انتخاب کنید</option>{list.map((m) => <option value={m.personId}>{fullName(m.person)}</option>)}</Select></Field>
  );
  const title = mode === 'in' ? `واریز به ${cardName}` : mode === 'out' ? `برگشت از ${cardName}` : old ? 'ویرایش پرداخت' : 'ثبت پرداخت واقعی';
  return (
    <Sheet title={title} onClose={onClose} footer={<button class="btn primary wide" onClick={submit}>{old ? 'ذخیره تغییرات' : `ثبت ${verb}`}</button>}>
      <p class="note">{mode === 'in' ? 'این مبلغ هزینه نیست و از سهم نهایی همین فرد کم می‌شود.' : mode === 'out' ? 'پولی که از کارت به این فرد برگشته است؛ طلب او را کم می‌کند.' : 'پرداخت تسویه هزینهٔ سفر حساب نمی‌شود و فقط مانده‌ها را تغییر می‌دهد.'}</p>
      {mode !== 'out' && personSelect(mode === 'in' ? 'واریزکننده' : 'پرداخت‌کننده', 'fromId', 'fromId')}
      {mode !== 'in' && personSelect('دریافت‌کننده', 'toId', 'toId')}
      <Field label="مبلغ" id="amount" error={e.of('amount')} hint={mode ? undefined : 'برای پرداخت جزئی، مبلغ را کمتر کنید.'}><MoneyInput name="payAmount" value={f.amount} onChange={set('amount')} /></Field>
      <Field label="تاریخ" id="date" error={e.of('date')}><DateField value={f.date} onChange={set('date')} /></Field>
      <Field label="توضیحات (اختیاری)" id="notes"><Area value={f.notes} onInput={set('notes')} /></Field>
    </Sheet>
  );
}
