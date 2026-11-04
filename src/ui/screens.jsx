import { h } from 'preact';
import { useState, useMemo, useRef } from 'preact/hooks';
import { Plus, Search, Users, Package, ReceiptText as Receipt, FileText, Map as MapIcon, ChevronLeft, Trash2, Share2, Download, Pencil, Archive, Upload, Tag, Settings as Gear, Route } from 'lucide-preact';
import { useApp, Empty, Check2, Stepper, Select, Chip, DateField, Field, Text, Balance, useOnce } from './kit.jsx';
import { Ticket, tripTotal, PeopleBalances, ExpenseRoad } from './shared.jsx';
import * as M from '../core/model.js';
import { FUND } from '../core/finance.js';
import { buildReport, WEIGHT_RULE } from '../report/data.js';
import { reportHtml } from '../report/html.js';
import { saveFile, shareFile } from '../core/platform.js';
import { addSampleTrip } from '../core/seed.js';
import { fullName, money, num, norm, toFa, jDate, jRange, jShort, isoToday } from '../core/format.js';

const { sortTrips, defaultTrip } = M;
const Fab = ({ onClick, label }) => <button class="fab" onClick={onClick}><Plus size={22} strokeWidth={2.6} /> {label}</button>;
const SearchBox = ({ value, onInput, placeholder }) => (
  <div class="search"><Search size={18} /><input aria-label={placeholder} placeholder={placeholder} value={value} onInput={(e) => onInput(e.currentTarget.value)} /></div>
);

// ---------- داشبورد
export function Dashboard() {
  const { state, open, go } = useApp();
  const trips = sortTrips(state.trips);
  const hero = trips[0];
  const recent = trips.filter((t) => t !== hero && t.status !== 'canceled').slice(0, 3);
  const last = [...state.expenses].filter((e) => e.status !== 'canceled').sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
  const planned = state.trips.filter((t) => t.status === 'planned').length;
  if (!state.trips.length) {
    return (
      <div class="page">
        <div class="first-run">
          <Ticket trip={{ id: '-', name: 'سفر بعدی شما', destination: 'مقصد را خودتان بنویسید', startDate: isoToday(), status: 'planned', participants: [] }} big />
          <h2>حساب‌وکتاب سفر گروهی، بدون دردسر</h2>
          <p>سفر را بسازید، همسفرها را اضافه کنید و هر خرجی را ثبت کنید. سفریار می‌گوید چه کسی به چه کسی چقدر بدهکار است.</p>
          <button class="btn primary wide" onClick={() => open('trip', { onSaved: (id) => go('trip', { id }) })}>ایجاد اولین سفر</button>
          <button class="btn ghost wide" onClick={() => open('person', {})}>ثبت همسفرها</button>
        </div>
      </div>
    );
  }
  return (
    <div class="page">
      <Ticket big trip={hero} onClick={() => go('trip', { id: hero.id })} />
      <div class="quick">
        <button class="q main" onClick={() => open('expense', { tripId: hero.status === 'canceled' ? undefined : hero.id })}><Receipt size={21} />ثبت هزینه</button>
        <button class="q" onClick={() => open('trip', { onSaved: (id) => go('trip', { id }) })}><Route size={21} />سفر جدید</button>
        <button class="q" onClick={() => open('person', {})}><Users size={21} />ثبت فرد</button>
        <button class="q" onClick={() => go('items')}><Package size={21} />وسایل</button>
        <button class="q" onClick={() => go('report', { tripId: hero.id })}><FileText size={21} />گزارش مالی</button>
      </div>
      <p class="counts">{toFa(state.trips.length)} سفر ثبت‌شده، {toFa(planned)} سفر برنامه‌ریزی‌شده</p>
      {last.length > 0 && <>
        <h2 class="sec">آخرین هزینه‌ها</h2>
        <ExpenseRoad showTrip expenses={[...last].sort((a, b) => b.date.localeCompare(a.date))} />
      </>}
      {recent.length > 0 && <>
        <h2 class="sec">سفرهای دیگر</h2>
        <div class="stack">{recent.map((t) => <Ticket key={t.id} trip={t} onClick={() => go('trip', { id: t.id })} />)}</div>
      </>}
    </div>
  );
}

// ---------- سفرها
export function Trips() {
  const { state, open, go } = useApp();
  const trips = sortTrips(state.trips);
  return (
    <div class="page">
      {trips.length === 0
        ? <Empty icon={MapIcon} title="هنوز سفری ثبت نشده" body="با ساختن سفر، می‌توانید همسفرها و هزینه‌ها را جداگانه نگه دارید." action="ایجاد اولین سفر" onAction={() => open('trip', { onSaved: (id) => go('trip', { id }) })} />
        : <div class="stack">{trips.map((t) => <Ticket key={t.id} trip={t} onClick={() => go('trip', { id: t.id })} />)}</div>}
      {trips.length > 0 && <Fab label="سفر جدید" onClick={() => open('trip', { onSaved: (id) => go('trip', { id }) })} />}
    </div>
  );
}

const TABS = [['people', 'افراد'], ['items', 'وسایل'], ['expenses', 'هزینه‌ها'], ['fund', 'کارت'], ['settle', 'تسویه']];
export function TripDetail({ id }) {
  const { state, act, open, go, toast, leaveTrip } = useApp();
  const [tab, setTab] = useState('expenses');
  const trip = state.trips.find((t) => t.id === id);
  if (!trip) return <div class="page"><Empty title="این سفر پیدا نشد" /></div>;
  const report = buildReport(state, id);
  const expenses = M.tripExpenses(state, id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const canceled = trip.status === 'canceled';
  return (
    <div class="page">
      <Ticket big trip={trip} />
      <div class="status-row" role="group" aria-label="وضعیت سفر">
        {Object.entries(M.STATUS).map(([k, label]) => (
          <Chip key={k} on={trip.status === k} onClick={() => {
            if (k === trip.status) return;
            const apply = () => { act((s) => M.setTripStatus(s, id, k)); toast(`وضعیت سفر: ${label}`); };
            if (k === 'canceled') open('confirm', { title: 'این سفر لغو شود؟', body: 'سوابق سفر حفظ می‌شود ولی در آمار سفرهای فعال نمی‌آید.', action: 'لغو سفر', danger: true, onYes: apply });
            else apply();
          }}>{label}</Chip>
        ))}
      </div>
      {trip.notes && <p class="note">{trip.notes}</p>}
      <div class="trip-actions">
        <button class="btn primary grow" disabled={canceled} onClick={() => open('expense', { tripId: id })}><Plus size={18} /> ثبت هزینه</button>
        <button class="btn ghost" onClick={() => go('report', { tripId: id })}><FileText size={18} /> گزارش</button>
        <button class="icon-btn boxed" aria-label="ویرایش سفر" onClick={() => open('trip', { id })}><Pencil size={18} /></button>
      </div>
      <div class="total-line"><span>مجموع هزینه‌ها</span><b>{money(report.summary.total)}</b></div>
      <div class="tabs" role="tablist">
        {TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} class={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>)}
      </div>
      {tab === 'people' && <TripPeople trip={trip} />}
      {tab === 'items' && <TripItems trip={trip} />}
      {tab === 'expenses' && (expenses.length ? <ExpenseRoad expenses={expenses} /> : <Empty icon={Receipt} title="هزینه‌ای ثبت نشده" body={trip.participants.length ? 'اولین خرج سفر را ثبت کنید.' : 'اول همسفرها را اضافه کنید.'} action={trip.participants.length ? (canceled ? null : 'ثبت هزینه') : 'افزودن فرد به سفر'} onAction={() => (trip.participants.length ? open('expense', { tripId: id }) : open('participants', { tripId: id }))} />)}
      {tab === 'fund' && <FundSection report={report} tripId={id} editable />}
      {tab === 'settle' && <>
        <h2 class="sec">سهم افراد</h2>
        <PeopleBalances report={report} />
        {report.fund.used && <FundNote fund={report.fund} />}
        <PaymentsList report={report} tripId={id} />
      </>}
      <button class="btn danger-ghost wide del-trip" onClick={() => {
        const n = M.tripExpenses(state, id).length;
        const pays = M.tripPayments(state, id).length;
        open('confirm', { title: `«${trip.name}» حذف شود؟`, body: `این سفر با ${toFa(n)} هزینه و ${toFa(pays)} پرداخت برای همیشه پاک می‌شود و قابل بازگشت نیست. افراد و فهرست وسایل می‌مانند. برای نگه‌داشتن سوابق، سفر را لغو کنید.`, action: 'حذف همیشگی سفر', danger: true, onYes: () => { act((st) => M.deleteTrip(st, id)); leaveTrip(id); toast('سفر حذف شد'); } });
      }}><Trash2 size={18} /> حذف سفر</button>
    </div>
  );
}
function TripPeople({ trip }) {
  const { state, act, open, toast } = useApp();
  const list = trip.participants.map((p) => ({ ...p, person: state.people.find((x) => x.id === p.personId) }));
  const here = list.filter((p) => !p.left);
  return <>
    <div class="row-between"><p class="counts">{toFa(here.length)} نفر، مجموع {toFa(here.reduce((s, p) => s + p.weight, 0))} سهم</p><button class="btn small" onClick={() => open('participants', { tripId: trip.id })}><Plus size={16} /> افزودن فرد</button></div>
    {here.length === 0 && <Empty icon={Users} title="هنوز شرکت‌کننده‌ای نیست" body="افراد هر سفر جداگانه انتخاب می‌شوند." />}
    <ul class="rows">
      {list.map((p) => (
        <li key={p.personId} class={`part-row${p.left ? ' faded' : ''}`}>
          <div class="grow"><strong>{fullName(p.person)}</strong>{p.left && <small class="muted"> خارج‌شده؛ سوابق مالی حفظ شده</small>}</div>
          {p.left
            ? <button class="btn small ghost" onClick={() => act((s) => M.addParticipants(s, trip.id, [p.personId]))}>بازگرداندن</button>
            : <>
              <Stepper label={`سهم ${fullName(p.person)}`} value={p.weight} onChange={(v) => {
                if (v === '' || v < 1) return;
                act((s) => M.setParticipantWeight(s, trip.id, p.personId, v));
                toast('سهم فقط برای هزینه‌های بعدی این سفر تغییر کرد');
              }} />
              <button class="icon-btn" aria-label={`حذف ${fullName(p.person)} از سفر`} onClick={() => {
                const rec = M.hasFinancialRecord(state, trip.id, p.personId);
                open('confirm', { title: 'از این سفر حذف شود؟', body: rec ? 'این فرد سابقهٔ مالی دارد؛ هزینه‌های قبلی و مانده‌اش حفظ می‌شود و فقط در هزینه‌های جدید انتخاب نمی‌شود.' : 'اطلاعات اصلی فرد در فهرست افراد می‌ماند.', action: 'حذف از سفر', danger: true, onYes: () => act((s) => M.removeParticipant(s, trip.id, p.personId)) });
              }}><Trash2 size={18} /></button>
            </>}
        </li>
      ))}
    </ul>
    {here.length > 0 && <p class="field-hint">{WEIGHT_RULE}</p>}
  </>;
}
function TripItems({ trip }) {
  const { act, open } = useApp();
  const got = trip.items.filter((x) => x.acquired).length;
  return <>
    <div class="row-between"><p class="counts">{trip.items.length ? `${toFa(got)} از ${toFa(trip.items.length)} وسیله تهیه شده` : 'وسایل موردنیاز'}</p><button class="btn small" onClick={() => open('tripItems', { tripId: trip.id })}><Plus size={16} /> افزودن وسیله</button></div>
    {trip.items.length === 0 && <Empty icon={Package} title="فهرست وسایل این سفر خالی است" body="تغییرات این فهرست به سفرهای دیگر سرایت نمی‌کند." />}
    <ul class="rows">
      {trip.items.map((x) => (
        <li key={x.id} class={`part-row item-row${x.acquired ? ' got' : ''}`}>
          <Check2 on={x.acquired} onClick={() => act((s) => M.updateTripItem(s, trip.id, x.id, { acquired: !x.acquired }))}>{x.name}</Check2>
          <Stepper max={100000} label={`تعداد ${x.name}`} value={x.qty} onChange={(v) => { if (v !== '' && v >= 1) act((s) => M.updateTripItem(s, trip.id, x.id, { qty: v })); }} />
          <button class="icon-btn" aria-label={`حذف ${x.name} از سفر`} onClick={() => act((s) => M.removeTripItem(s, trip.id, x.id))}><Trash2 size={18} /></button>
        </li>
      ))}
    </ul>
  </>;
}
const FundNote = ({ fund }) => (
  <p class={`fund-note${fund.balance < 0 ? ' neg' : ''}`}>
    {fund.balance === 0 && `موجودی ${fund.name} صفر است.`}
    {fund.balance > 0 && `${money(fund.balance)} در ${fund.name} مانده است؛ طلب افراد از همین موجودی برمی‌گردد.`}
    {fund.balance < 0 && `هزینه‌های ${fund.name} ${money(fund.balance)} بیشتر از واریزهاست. اگر کسی این مبلغ را از جیب داده، او را پرداخت‌کنندهٔ آن هزینه کنید.`}
  </p>
);
/** کارت مشترک سفر: واریز افراد، هزینه از کارت و موجودی */
function FundSection({ report, tripId, editable }) {
  const { act, open, toast } = useApp();
  const { fund } = report;
  const [name, setName] = useState(fund.name);
  return <>
    {editable && <Field label="نام کارت مشترک این سفر"><Text name="fundName" value={name} onInput={setName} onBlur={() => {
      if (name.trim() && name.trim() !== fund.name) { act((s) => M.setFundName(s, tripId, name)); toast('نام کارت ذخیره شد'); } else setName(fund.name);
    }} /></Field>}
    <div class="fund-card">
      <p class="fund-label">موجودی {fund.name}</p>
      <p class="fund-balance" data-fund-balance>{fund.balance < 0 ? 'منفی ' : ''}{money(fund.balance)}</p>
      <dl class="mini">
        <div><dt>واریزها</dt><dd>{num(fund.deposits)}</dd></div>
        <div><dt>هزینه از کارت</dt><dd>{num(fund.spent)}</dd></div>
        <div><dt>برگشت به افراد</dt><dd>{num(fund.refunds)}</dd></div>
      </dl>
    </div>
    <div class="foot-row">
      <button class="btn grow" data-act="deposit" onClick={() => open('payment', { tripId, fund: 'in' })}><Plus size={18} /> ثبت واریز</button>
      <button class="btn ghost grow" data-act="refund" onClick={() => open('payment', { tripId, fund: 'out' })}>برگشت از کارت</button>
    </div>
    {fund.used && <FundNote fund={fund} />}
    {fund.tx.length === 0 && <p class="note">وقتی یکی از همسفرها به این کارت پول می‌ریزد، واریزش را ثبت کنید تا از سهمش کم شود. هزینه‌ای را که با این کارت پرداخت شده، با انتخاب «{fund.name}» به‌عنوان پرداخت‌کننده ثبت کنید.</p>}
    <ul class="rows">
      {fund.tx.map((p) => {
        const incoming = p.toId === FUND;
        return (
          <li key={p.id} class="part-row">
            <div class="grow"><strong>{incoming ? p.from : p.to}</strong><small class="muted block">{incoming ? 'واریز به کارت' : 'برگشت از کارت'}؛ {jDate(p.date)}{p.notes ? `؛ ${p.notes}` : ''}</small></div>
            <b>{num(p.amount)}</b>
            <button class="icon-btn" aria-label="ویرایش" onClick={() => open('payment', { id: p.id })}><Pencil size={17} /></button>
            <button class="icon-btn" aria-label="لغو" onClick={() => open('confirm', { title: 'این مورد لغو شود؟', body: 'موجودی کارت و مانده افراد دوباره محاسبه می‌شود.', action: 'لغو', danger: true, onYes: () => act((s) => M.setPaymentStatus(s, p.id, 'canceled')) })}><Trash2 size={17} /></button>
          </li>
        );
      })}
    </ul>
  </>;
}

function PaymentsList({ report, tripId }) {
  const { act, open, state } = useApp();
  const canceled = state.payments.filter((p) => p.tripId === tripId && p.status === 'canceled' && p.fromId !== FUND && p.toId !== FUND);
  return <>
    <div class="row-between sec-row"><h2 class="sec">پرداخت‌های ثبت‌شده</h2><button class="btn small" onClick={() => open('payment', { tripId })}><Plus size={16} /> ثبت پرداخت</button></div>
    {report.payments.length === 0 && <p class="note">هنوز پرداخت واقعی ثبت نشده است.</p>}
    <ul class="rows">
      {report.payments.map((p) => (
        <li key={p.id} class="part-row">
          <div class="grow"><strong>{p.from} به {p.to}</strong><small class="muted block">{jDate(p.date)}{p.notes ? `؛ ${p.notes}` : ''}</small></div>
          <b>{num(p.amount)}</b>
          <button class="icon-btn" aria-label="ویرایش پرداخت" onClick={() => open('payment', { id: p.id })}><Pencil size={17} /></button>
          <button class="icon-btn" aria-label="لغو پرداخت" onClick={() => open('confirm', { title: 'این پرداخت لغو شود؟', body: 'مانده بدهی و طلب دوباره محاسبه می‌شود.', action: 'لغو پرداخت', danger: true, onYes: () => act((s) => M.setPaymentStatus(s, p.id, 'canceled')) })}><Trash2 size={17} /></button>
        </li>
      ))}
    </ul>
    {canceled.length > 0 && <p class="field-hint">{toFa(canceled.length)} پرداخت لغوشده در محاسبات نیامده است.</p>}
  </>;
}

// ---------- افراد
export function People() {
  const { state, open, go } = useApp();
  const [q, setQ] = useState('');
  const [showOff, setShowOff] = useState(false);
  const list = state.people.filter((p) => (showOff || p.active) && norm(fullName(p)).includes(norm(q))).sort((a, b) => fullName(a).localeCompare(fullName(b), 'fa'));
  const off = state.people.filter((p) => !p.active).length;
  if (!state.people.length) return <div class="page"><Empty icon={Users} title="هنوز کسی ثبت نشده" body="همسفرها را یک بار ثبت کنید و در هر سفر فقط انتخابشان کنید." action="ثبت اولین فرد" onAction={() => open('person', {})} /></div>;
  return (
    <div class="page">
      <SearchBox value={q} onInput={setQ} placeholder="جست‌وجوی نام و نام خانوادگی" />
      {off > 0 && <div class="chips pad"><Chip on={showOff} onClick={() => setShowOff(!showOff)}>نمایش غیرفعال‌ها ({toFa(off)})</Chip></div>}
      {list.length === 0 && <p class="note">کسی با این نام پیدا نشد.</p>}
      <ul class="rows">
        {list.map((p) => (
          <li key={p.id}><button class="link-row" onClick={() => go('person', { id: p.id })}>
            <span class="grow"><strong>{fullName(p)}</strong>{!p.active && <small class="muted"> غیرفعال</small>}</span>
            <small class="muted">{toFa(p.weight)} سهم</small><ChevronLeft size={18} />
          </button></li>
        ))}
      </ul>
      <Fab label="ثبت فرد" onClick={() => open('person', {})} />
    </div>
  );
}
export function PersonDetail({ id }) {
  const { state, act, open, go, toast } = useApp();
  const p = state.people.find((x) => x.id === id);
  if (!p) return <div class="page"><Empty title="این فرد پیدا نشد" /></div>;
  const trips = state.trips.filter((t) => t.participants.some((x) => x.personId === id));
  return (
    <div class="page">
      <div class="person-head">
        <h2>{fullName(p)}</h2>
        <p>{toFa(p.weight)} نفر تحت مسئولیت{p.active ? '' : '؛ غیرفعال'}</p>
        {p.notes && <p class="note">{p.notes}</p>}
        <div class="foot-row">
          <button class="btn ghost" onClick={() => open('person', { id })}><Pencil size={17} /> ویرایش</button>
          <button class="btn ghost" onClick={() => {
            if (p.active) open('confirm', { title: 'این فرد غیرفعال شود؟', body: 'در سفرهای جدید انتخاب نمی‌شود ولی سوابق مالی‌اش حفظ می‌شود.', action: 'غیرفعال کردن', danger: true, onYes: () => { act((s) => M.setPersonActive(s, id, false)); toast('فرد غیرفعال شد'); } });
            else { act((s) => M.setPersonActive(s, id, true)); toast('فرد فعال شد'); }
          }}>{p.active ? 'غیرفعال کردن' : 'فعال کردن'}</button>
        </div>
      </div>
      <h2 class="sec">سفرها و سهم مالی</h2>
      {trips.length === 0 && <p class="note">این فرد هنوز در سفری نیست.</p>}
      <ul class="rows">
        {trips.map((t) => {
          const r = buildReport(state, t.id).people.find((x) => x.id === id);
          return (
            <li key={t.id}><button class="link-row col" onClick={() => go('trip', { id: t.id })}>
              <span class="row-top"><strong>{t.name}</strong><Balance value={r?.balance || 0} /></span>
              <small class="muted">{jShort(t.startDate)}؛ سهم {num(r?.share || 0)}، پرداخت هزینه {num(r?.paid || 0)}، واریز به کارت {num(r?.deposit || 0)}</small>
            </button></li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------- وسایل
export function Items() {
  const { state, act, open, toast } = useApp();
  const [q, setQ] = useState('');
  const list = state.items.filter((i) => norm(i.name).includes(norm(q))).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'fa'));
  if (!state.items.length) return <div class="page"><Empty icon={Package} title="فهرست وسایل خالی است" body="هر وسیله را یک بار تعریف کنید و در هر سفر تعدادش را تغییر دهید." action="افزودن وسیله" onAction={() => open('item', {})} /><button class="btn ghost wide" onClick={() => { act((s) => M.addStarterItems(s)); toast('وسایل پیشنهادی اضافه شد'); }}>افزودن وسایل پیشنهادی</button></div>;
  return (
    <div class="page">
      <SearchBox value={q} onInput={setQ} placeholder="جست‌وجوی وسیله" />
      <ul class="rows">
        {list.map((i) => (
          <li key={i.id} class={`part-row${i.active ? '' : ' faded'}`}>
            <div class="grow"><strong>{i.name}</strong><small class="muted block">{toFa(i.defaultQty)} عدد{i.active ? '' : '؛ غیرفعال'}</small></div>
            <button class="icon-btn" aria-label={`ویرایش ${i.name}`} onClick={() => open('item', { id: i.id })}><Pencil size={17} /></button>
            {i.active
              ? <button class="icon-btn" aria-label={`حذف ${i.name}`} onClick={() => {
                const used = M.itemInUse(state, i.id);
                open('confirm', { title: used ? 'این وسیله غیرفعال شود؟' : 'این وسیله حذف شود؟', body: used ? 'در فهرست سفرهای قبلی می‌ماند ولی برای سفرهای جدید پیشنهاد نمی‌شود.' : undefined, action: used ? 'غیرفعال کردن' : 'حذف وسیله', danger: true, onYes: () => act((s) => M.removeItem(s, i.id)) });
              }}><Trash2 size={17} /></button>
              : <button class="btn small ghost" onClick={() => act((s) => M.setItemActive(s, i.id, true))}>فعال کردن</button>}
          </li>
        ))}
      </ul>
      <Fab label="افزودن وسیله" onClick={() => open('item', {})} />
    </div>
  );
}

// ---------- هزینه‌ها
export function Expenses({ tripId: initial }) {
  const { state, open, go } = useApp();
  const [f, setF] = useState({ tripId: initial || defaultTrip(state.trips)?.id || '', categoryId: '', payerId: '', from: '', to: '', canceled: false });
  const [limit, setLimit] = useState(60);
  const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v })); setLimit(60); };
  const list = useMemo(() => state.expenses.filter((e) =>
    (!f.tripId || e.tripId === f.tripId) && (!f.categoryId || e.categoryId === f.categoryId) && (!f.payerId || e.payerId === f.payerId) &&
    (!f.from || e.date >= f.from) && (!f.to || e.date <= f.to) && (f.canceled || e.status !== 'canceled')
  ).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt), [state.expenses, f]);
  const sum = list.reduce((s, e) => (e.status === 'canceled' ? s : s + e.amount), 0);
  const [more, setMore] = useState(false);
  if (!state.expenses.length) {
    return <div class="page"><Empty icon={Receipt} title="هنوز هزینه‌ای ثبت نشده" body={state.trips.length ? 'خرج‌های سفر را همان لحظه ثبت کنید تا چیزی از قلم نیفتد.' : 'برای ثبت هزینه اول یک سفر بسازید.'} action={state.trips.length ? 'ثبت هزینه' : 'سفر جدید'} onAction={() => (state.trips.length ? open('expense', {}) : open('trip', { onSaved: (id) => go('trip', { id }) }))} /></div>;
  }
  return (
    <div class="page">
      <div class="filters">
        <Select aria-label="فیلتر سفر" value={f.tripId} onChange={set('tripId')}><option value="">همه سفرها</option>{sortTrips(state.trips).map((t) => <option value={t.id}>{t.name}</option>)}</Select>
        <button class={`btn small ${more ? '' : 'ghost'}`} onClick={() => setMore(!more)}>فیلترها</button>
      </div>
      {more && <div class="filter-more">
        <Select aria-label="فیلتر دسته" value={f.categoryId} onChange={set('categoryId')}><option value="">همه دسته‌ها</option>{state.categories.map((c) => <option value={c.id}>{c.name}</option>)}</Select>
        <Select aria-label="فیلتر پرداخت‌کننده" value={f.payerId} onChange={set('payerId')}><option value="">همه پرداخت‌کننده‌ها</option><option value={FUND}>کارت مشترک</option>{state.people.map((p) => <option value={p.id}>{fullName(p)}</option>)}</Select>
        <div class="two"><DateField value={f.from} onChange={set('from')} clearable placeholder="از تاریخ" /><DateField value={f.to} onChange={set('to')} clearable placeholder="تا تاریخ" /></div>
        <Chip on={f.canceled} onClick={() => set('canceled')(!f.canceled)}>نمایش لغوشده‌ها</Chip>
      </div>}
      <div class="total-line"><span>{toFa(list.length)} هزینه</span><b>{money(sum)}</b></div>
      {list.length === 0 ? <p class="note">با این فیلترها هزینه‌ای پیدا نشد.</p> : <ExpenseRoad showTrip={!f.tripId} expenses={list.slice(0, limit)} />}
      {list.length > limit && <button class="btn ghost wide" onClick={() => setLimit(limit + 60)}>نمایش بیشتر</button>}
      <Fab label="ثبت هزینه" onClick={() => open('expense', { tripId: f.tripId || undefined })} />
    </div>
  );
}

// ---------- گزارش
export function Report({ tripId: initial }) {
  const { state, open, toast, loadPdfFonts } = useApp();
  const trips = sortTrips(state.trips);
  const [picked, setTripId] = useState(initial || '');
  const tripId = trips.some((t) => t.id === picked) ? picked : trips[0]?.id || '';
  const [busy, setBusy] = useState('');
  const [sort, setSort] = useState('date');
  const [catF, setCatF] = useState('');
  const [payF, setPayF] = useState('');
  const [openRow, setOpenRow] = useState(null);
  if (!trips.length) return <div class="page"><Empty icon={FileText} title="گزارشی برای نمایش نیست" body="پس از ساختن سفر و ثبت هزینه، سهم هر نفر اینجا می‌آید." /></div>;
  const r = buildReport(state, tripId);
  const s = r.summary;
  const safeName = r.trip.name.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-');
  const run = (key, fn) => async () => {
    if (busy) return;
    setBusy(key);
    try { const m = await fn(); if (m) toast(m); }
    catch (e) { if (!/cancel/i.test(e?.message || '')) toast(`خروجی ساخته نشد: ${e?.message || 'خطای نامشخص'}`, 'error'); }
    finally { setBusy(''); }
  };
  const makePdf = async () => {
    const [{ reportPdf }, fonts] = await Promise.all([import('../report/pdf.js'), loadPdfFonts()]);
    return reportPdf(r, fonts);
  };
  const rows = r.expenses.filter((e) => (!catF || e.categoryId === catF) && (!payF || e.payerId === payF));
  rows.sort(sort === 'date' ? (a, b) => a.date.localeCompare(b.date) : sort === 'category' ? (a, b) => a.category.localeCompare(b.category, 'fa') : (a, b) => a.payer.localeCompare(b.payer, 'fa'));
  const label = (k, t) => (busy === k ? 'در حال ساخت…' : t);
  return (
    <div class="page">
      <Field label="سفر"><Select name="reportTrip" value={tripId} onChange={setTripId}>{trips.map((t) => <option value={t.id}>{t.name}</option>)}</Select></Field>
      {r.trip.status === 'canceled' && <div class="callout"><p>این سفر لغو شده و در آمار سفرهای فعال نمی‌آید. سوابقش برای مشاهده حفظ شده است.</p></div>}
      <div class="rep-head">
        <p class="rep-dest">{r.trip.destination}؛ {jRange(r.trip.startDate, r.trip.endDate)}</p>
        <p class="rep-total">{money(s.total)}</p>
        <p class="rep-cap">جمع {toFa(s.expenseCount)} هزینهٔ معتبر برای {toFa(s.participants)} نفر</p>
        <dl class="mini wide">
          <div><dt>پرداخت‌های ثبت‌شده</dt><dd>{num(s.paymentsTotal)}</dd></div>
          <div><dt>باقی‌مانده برای تسویه</dt><dd>{num(s.remaining)}</dd></div>
          <div><dt>بدهکاران</dt><dd>{toFa(s.debtors)} نفر</dd></div>
          <div><dt>طلبکاران</dt><dd>{toFa(s.creditors)} نفر</dd></div>
        </dl>
      </div>
      <div class="exports">
        <button class="btn primary" disabled={!!busy} data-act="pdf" onClick={run('pdf', async () => saveFile(`گزارش-${safeName}.pdf`, await makePdf(), 'application/pdf', `گزارش مالی ${r.trip.name}`))}><Download size={18} /> {label('pdf', 'دریافت PDF')}</button>
        <button class="btn ghost" disabled={!!busy} onClick={run('share', async () => shareFile(`گزارش-${safeName}.pdf`, await makePdf(), 'application/pdf', `گزارش مالی ${r.trip.name}`))}><Share2 size={18} /> {label('share', 'اشتراک PDF')}</button>
        <button class="btn ghost" disabled={!!busy} data-act="html" onClick={run('html', async () => saveFile(`گزارش-${safeName}.html`, reportHtml(r), 'text/html', `گزارش مالی ${r.trip.name}`))}><FileText size={18} /> {label('html', 'گزارش HTML')}</button>
      </div>
      <h2 class="sec">سهم افراد</h2>
      <PeopleBalances report={r} />
      <p class="field-hint">{WEIGHT_RULE} مانده با احتساب {r.fund.used ? 'واریز به کارت و ' : ''}پرداخت‌های ثبت‌شده است.</p>
      {r.fund.used && <FundNote fund={r.fund} />}
      <h2 class="sec">{r.fund.name}</h2>
      <FundSection report={r} tripId={tripId} />
      <PaymentsList report={r} tripId={tripId} />
      <h2 class="sec">جزئیات هزینه‌ها</h2>
      {r.expenses.length === 0 ? <p class="note">این سفر هنوز هزینه‌ای ندارد.</p> : <>
        <div class="filter-more">
          <div class="two">
            <Select aria-label="فیلتر دسته" value={catF} onChange={setCatF}><option value="">همه دسته‌ها</option>{[...new Map(r.expenses.map((e) => [e.categoryId, e.category]))].map(([id, n]) => <option value={id}>{n}</option>)}</Select>
            <Select aria-label="فیلتر پرداخت‌کننده" value={payF} onChange={setPayF}><option value="">همه پرداخت‌کننده‌ها</option>{[...new Map(r.expenses.map((e) => [e.payerId, e.payer]))].map(([id, n]) => <option value={id}>{n}</option>)}</Select>
          </div>
          <div class="chips">{[['date', 'تاریخ'], ['category', 'دسته'], ['payer', 'پرداخت‌کننده']].map(([k, t]) => <Chip key={k} on={sort === k} onClick={() => setSort(k)}>مرتب بر اساس {t}</Chip>)}</div>
        </div>
        <ol class="rows">
          {rows.map((e) => {
            const i = r.expenses.indexOf(e);
            return (
              <li key={e.id}>
                <button class="link-row col" aria-expanded={openRow === e.id} onClick={() => setOpenRow(openRow === e.id ? null : e.id)}>
                  <span class="row-top"><strong>{toFa(i + 1)}. {e.title}</strong><b>{num(e.amount)}</b></span>
                  <small class="muted">{jShort(e.date)}؛ {e.category}؛ پرداخت: {e.payer}</small>
                </button>
                {openRow === e.id && <ul class="share-list">{e.shares.map((x) => <li key={x.id} class="row-top"><span>{x.name}{x.weight > 1 ? ` (${toFa(x.weight)} سهم)` : ''}</span><span>{num(x.amount)}</span></li>)}</ul>}
              </li>
            );
          })}
        </ol>
      </>}
    </div>
  );
}

// ---------- بیشتر و تنظیمات
export function More() {
  const { go, state } = useApp();
  const row = (name, Icon, title, sub) => <li><button class="link-row" onClick={() => go(name)}><Icon size={21} /><span class="grow"><strong>{title}</strong><small class="muted block">{sub}</small></span><ChevronLeft size={18} /></button></li>;
  return <div class="page"><ul class="rows">
    {row('people', Users, 'افراد', `${toFa(state.people.filter((p) => p.active).length)} فرد فعال`)}
    {row('items', Package, 'وسایل', `${toFa(state.items.filter((p) => p.active).length)} وسیله`)}
    {row('settings', Gear, 'تنظیمات و پشتیبان‌گیری', 'دسته‌بندی‌ها، پشتیبان و بازیابی')}
  </ul></div>;
}
export function Settings() {
  const { state, act, open, toast, replaceAll, go } = useApp();
  const fileRef = useRef();
  const [name, setName] = useState('');
  const once = useOnce();
  const backup = async (share) => {
    const text = JSON.stringify({ ...state, exportedAt: Date.now() }, null, 1);
    const file = 'safaryar-backup.json';
    try {
      const m = share ? await shareFile(file, text, 'application/json', 'پشتیبان سفریار') : await saveFile(file, text, 'application/json', 'پشتیبان سفریار');
      if (m) toast(m);
    } catch (e) { if (!/cancel/i.test(e?.message || '')) toast(`پشتیبان ساخته نشد: ${e?.message || ''}`, 'error'); }
  };
  const restore = async (e) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    try {
      const data = M.migrate(JSON.parse(await file.text()));
      open('confirm', { title: 'اطلاعات فعلی جایگزین شود؟', body: `این پشتیبان ${toFa(data.trips.length)} سفر و ${toFa(data.expenses.length)} هزینه دارد. همهٔ اطلاعات فعلی برنامه جای خود را به آن می‌دهد.`, action: 'بازیابی پشتیبان', danger: true, onYes: () => { replaceAll(data); toast('پشتیبان بازیابی شد'); } });
    } catch (err) { toast(err instanceof SyntaxError ? 'این فایل، پشتیبان معتبر سفریار نیست' : err.message, 'error'); }
  };
  return (
    <div class="page">
      <h2 class="sec">پشتیبان‌گیری</h2>
      <p class="note">اطلاعات فقط روی همین گوشی ذخیره می‌شود و برنامه بدون اینترنت کامل کار می‌کند. با حذف برنامه، اطلاعات هم پاک می‌شود؛ پس از هر سفر پشتیبان بگیرید.</p>
      <div class="exports">
        <button class="btn primary" onClick={() => backup(false)}><Archive size={18} /> ذخیره پشتیبان</button>
        <button class="btn ghost" onClick={() => backup(true)}><Share2 size={18} /> ارسال پشتیبان</button>
        <button class="btn ghost" onClick={() => fileRef.current.click()}><Upload size={18} /> بازیابی پشتیبان</button>
        <input ref={fileRef} data-restore type="file" hidden onChange={restore} />
      </div>
      <h2 class="sec">دسته‌بندی هزینه‌ها</h2>
      <p class="field-hint">دسته‌بندی فقط برای گزارش است و سهم کسی را تغییر نمی‌دهد.</p>
      <ul class="rows">
        {state.categories.map((c) => (
          <li key={c.id} class={`part-row${c.active ? '' : ' faded'}`}>
            <div class="grow"><Tag size={15} /> {c.name}</div>
            <button class="btn small ghost" onClick={() => act((s) => M.setCategoryActive(s, c.id, !c.active))}>{c.active ? 'غیرفعال کردن' : 'فعال کردن'}</button>
          </li>
        ))}
      </ul>
      <form class="foot-row add-cat" onSubmit={(e) => { e.preventDefault(); once(() => { try { act((s) => M.saveCategory(s, { name })); setName(''); toast('دسته اضافه شد'); } catch (err) { toast(err.message, 'error'); } })(); }}>
        <Text aria-label="نام دسته جدید" placeholder="نام دسته جدید" value={name} onInput={setName} />
        <button class="btn small" type="submit">افزودن دسته</button>
      </form>
      <h2 class="sec">سفر نمونه</h2>
      <p class="note">برای آشنایی با برنامه، سفر سه‌نفرهٔ مریوان با سه هزینه ساخته می‌شود. اطلاعات شما تغییر نمی‌کند.</p>
      <button class="btn ghost wide" onClick={once(() => { let id; act((s) => { const r = addSampleTrip(s); id = r.tripId; return r.state; }); toast('سفر نمونه ساخته شد'); go('trip', { id }); })}>ساختن سفر نمونه</button>
      <p class="version">سفریار، نسخه {toFa(__APP_VERSION__)}</p>
    </div>
  );
}
