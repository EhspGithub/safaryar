import { h } from 'preact';
import { useApp } from './kit.jsx';
import { money, num, toFa, jRange, jShort } from '../core/format.js';
import { STATUS, tripExpenses, fundName } from '../core/model.js';
import { FUND } from '../core/finance.js';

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

/** جدول فشردهٔ سهم افراد؛ ستون واریز فقط وقتی می‌آید که سفر از کارت مشترک استفاده کند. */
export function PeopleBalances({ report }) {
  const fund = report.fund.tx.length > 0;
  return (
    <div class={`share-table${fund ? ' with-fund' : ''}`} role="table" aria-label="سهم افراد">
      <div class="st-row st-head" role="row">
        <span role="columnheader">نام</span><span role="columnheader">سهم</span><span role="columnheader">پرداخت</span>{fund && <span role="columnheader">واریز</span>}<span role="columnheader">مانده</span>
      </div>
      {report.people.map((p) => (
        <div key={p.id} class="st-row person-bal" role="row">
          <span class="st-name" role="cell">{p.name}{p.weight > 1 && <small> ({toFa(p.weight)} سهم)</small>}{p.left && <small> خارج‌شده</small>}</span>
          <span role="cell">{num(p.share)}</span>
          <span role="cell">{num(p.paid)}</span>
          {fund && <span role="cell">{num(p.deposit)}</span>}
          <span class={`st-bal ${p.status}`} role="cell">{p.status === 'settled' ? 'تسویه' : `${p.status === 'creditor' ? 'طلب' : 'بدهی'} ${num(p.balance)}`}</span>
        </div>
      ))}
    </div>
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
                {e.payerId === FUND ? `از ${fundName(state.trips.find((t) => t.id === e.tripId))} پرداخت شد` : `${person(e.payerId)?.firstName} پرداخت کرد`}، برای {toFa(e.beneficiaries.length)} نفر؛ {cat(e.categoryId)}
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
