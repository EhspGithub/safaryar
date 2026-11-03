import { h } from 'preact';
import { Users, Wallet, ArrowLeft, Check } from 'lucide-preact';
import { useApp, Balance } from './kit.jsx';
import { money, num, toFa, jRange, jShort } from '../core/format.js';
import { STATUS, tripExpenses } from '../core/model.js';
import { STATE_LABEL } from '../report/data.js';

export function tripTotal(state, id) {
  return tripExpenses(state, id).reduce((s, e) => (e.status === 'canceled' ? s : s + e.amount), 0);
}

/** بلیت سفر: عنصر شاخص برنامه. ته‌بلیت تعداد نفرات را نشان می‌دهد. */
export function Ticket({ trip, onClick, big }) {
  const { state } = useApp();
  const count = trip.participants.filter((p) => !p.left).length;
  const total = tripTotal(state, trip.id);
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag class={`ticket st-${trip.status}${big ? ' big' : ''}`} onClick={onClick}>
      <span class="ticket-main">
        <span class="ticket-status">{STATUS[trip.status]}</span>
        <span class="ticket-name">{trip.name}</span>
        <span class="ticket-line">{trip.destination}</span>
        <span class="ticket-line">{jRange(trip.startDate, trip.endDate)}</span>
      </span>
      <span class="ticket-stub">
        <b>{toFa(count)}</b><small>نفر</small>
        {total > 0 && <span class="stub-total">{compactMoney(total)}</span>}
      </span>
    </Tag>
  );
}
function compactMoney(n) {
  if (n >= 1_000_000) return `${toFa((Math.round(n / 100_000) / 10).toString().replace('.', '٫'))} میلیون`;
  return `${num(n)} ت`;
}
export const fullMoney = money;

export function SettlementList({ report, onPay }) {
  if (!report.settlement.length) {
    return <p class="note">{report.expenses.length ? 'همه تسویه هستند؛ پرداختی لازم نیست.' : 'هنوز هزینه‌ای ثبت نشده است.'}</p>;
  }
  return (
    <ul class="settle">
      {report.settlement.map((t) => (
        <li class={`stub-row s-${t.state}`} key={`${t.fromId}-${t.toId}`}>
          <p class="stub-who"><b>{t.from}</b> باید به <b>{t.to}</b> پرداخت کند</p>
          <div class="stub-mid">
            {t.state === 'paid'
              ? <p class="stub-amount done"><Check size={18} strokeWidth={3} /> {money(t.paid)}</p>
              : <p class="stub-amount">{money(t.remaining)}</p>}
            {t.state !== 'paid' && onPay && <button class="btn small" onClick={() => onPay(t)}>ثبت پرداخت</button>}
          </div>
          <p class="stub-state">
            {STATE_LABEL[t.state]}
            {t.state === 'partial' && `؛ ${num(t.paid)} از ${num(t.total)} تومان پرداخت شده`}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function PeopleBalances({ report }) {
  return (
    <ul class="rows">
      {report.people.map((p) => (
        <li key={p.id} class="person-bal">
          <div class="row-top">
            <strong>{p.name}{p.left ? ' (خارج‌شده)' : ''}</strong>
            <Balance value={p.balance} />
          </div>
          <dl class="mini">
            <div><dt>تحت مسئولیت</dt><dd>{toFa(p.weight)}</dd></div>
            <div><dt>سهم هزینه</dt><dd>{num(p.share)}</dd></div>
            <div><dt>پرداخت هزینه</dt><dd>{num(p.paid)}</dd></div>
            <div><dt>تسویه پرداختی</dt><dd>{num(p.sent)}</dd></div>
            <div><dt>تسویه دریافتی</dt><dd>{num(p.received)}</dd></div>
          </dl>
        </li>
      ))}
    </ul>
  );
}

/** فهرست هزینه‌ها روی خط جاده: هر روز یک ایستگاه است. */
export function ExpenseRoad({ expenses, showTrip }) {
  const { state, open } = useApp();
  const days = [];
  for (const e of expenses) {
    const last = days[days.length - 1];
    if (last && last.date === e.date) last.items.push(e);
    else days.push({ date: e.date, items: [e] });
  }
  const person = (id) => state.people.find((p) => p.id === id);
  const cat = (id) => state.categories.find((c) => c.id === id)?.name || '';
  return (
    <div class="road">
      {days.map((d) => (
        <section key={d.date} class="road-day">
          <h3 class="road-date">{jShort(d.date)}</h3>
          {d.items.map((e) => (
            <button key={e.id} class={`exp${e.status === 'canceled' ? ' canceled' : ''}`} onClick={() => open('expenseView', { id: e.id })}>
              <span class="exp-top">
                <span class="exp-title">{e.title}</span>
                <span class="exp-amount">{num(e.amount)}</span>
              </span>
              <span class="exp-sub">
                {person(e.payerId)?.firstName} پرداخت کرد، برای {toFa(e.beneficiaries.length)} نفر؛ {cat(e.categoryId)}
                {showTrip && `؛ ${state.trips.find((t) => t.id === e.tripId)?.name || ''}`}
              </span>
              {e.status === 'canceled' && <span class="exp-flag">لغوشده</span>}
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}
