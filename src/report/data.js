import { computeLedger, settlementStatus, splitAmount, remainingToSettle } from '../core/finance.js';
import { fullName } from '../core/format.js';

export const STATE_LABEL = { unpaid: 'پرداخت نشده', partial: 'پرداخت جزئی', paid: 'پرداخت کامل' };
export const FIN_LABEL = { creditor: 'طلبکار', debtor: 'بدهکار', settled: 'تسویه' };
export const WEIGHT_RULE = 'سهم هر فرد متناسب با تعداد افراد تحت مسئولیت اوست: فردی با تعداد ۲، در شرایط یکسان دو سهم می‌گیرد.';

/** همهٔ اعداد گزارش از اینجا می‌آید تا صفحهٔ برنامه، HTML و PDF یکسان باشند. فقط دادهٔ همین سفر خوانده می‌شود. */
export function buildReport(state, tripId) {
  const trip = state.trips.find((t) => t.id === tripId);
  if (!trip) throw new Error('این سفر پیدا نشد');
  const person = (id) => state.people.find((p) => p.id === id);
  const name = (id) => fullName(person(id));
  const cat = (id) => state.categories.find((c) => c.id === id)?.name || 'بدون دسته';
  const allExpenses = state.expenses.filter((e) => e.tripId === tripId);
  const payments = state.payments.filter((p) => p.tripId === tripId && p.status !== 'canceled');
  const valid = allExpenses.filter((e) => e.status !== 'canceled');
  const ledger = computeLedger(valid, payments);
  const ids = [...new Set([...trip.participants.filter((p) => !p.left).map((p) => p.personId), ...Object.keys(ledger.rows)])];
  const people = ids.map((id) => {
    const r = ledger.rows[id] || { paid: 0, share: 0, sent: 0, received: 0, balance: 0 };
    const part = trip.participants.find((p) => p.personId === id);
    return {
      id, name: name(id), weight: part?.weight ?? person(id)?.weight ?? 1, left: !!part?.left,
      share: r.share, paid: r.paid, sent: r.sent, received: r.received, balance: r.balance,
      status: r.balance > 0 ? 'creditor' : r.balance < 0 ? 'debtor' : 'settled',
    };
  }).sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name, 'fa'));
  const expenses = [...valid].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt).map((e) => {
    const shares = splitAmount(e.amount, e.beneficiaries);
    return {
      id: e.id, date: e.date, createdAt: e.createdAt, title: e.title, categoryId: e.categoryId, category: cat(e.categoryId), amount: e.amount,
      payerId: e.payerId, payer: name(e.payerId), notes: e.notes,
      shares: e.beneficiaries.map((b) => ({ id: b.personId, name: name(b.personId), weight: b.weight, amount: shares[b.personId] })),
    };
  });
  const settlement = settlementStatus(ledger, payments).map((r) => ({ ...r, from: name(r.fromId), to: name(r.toId) }));
  return {
    trip, people, expenses, settlement,
    payments: [...payments].sort((a, b) => a.date.localeCompare(b.date)).map((p) => ({ ...p, from: name(p.fromId), to: name(p.toId) })),
    canceledCount: allExpenses.length - valid.length,
    summary: {
      participants: trip.participants.filter((p) => !p.left).length,
      expenseCount: valid.length,
      total: ledger.total,
      paymentsTotal: ledger.paymentsTotal,
      debtors: people.filter((p) => p.status === 'debtor').length,
      creditors: people.filter((p) => p.status === 'creditor').length,
      remaining: remainingToSettle(ledger),
    },
  };
}
