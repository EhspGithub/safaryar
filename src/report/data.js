import { computeLedger, splitAmount, remainingToSettle, FUND } from '../core/finance.js';
import { fundName } from '../core/model.js';
import { fullName, money } from '../core/format.js';

export const WEIGHT_RULE = 'سهم هر فرد متناسب با تعداد افراد تحت مسئولیت اوست: فردی با تعداد ۲، در شرایط یکسان دو سهم می‌گیرد.';

export const balanceLabel = (p) => (p.balance === 0 ? 'تسویه' : `${p.balance > 0 ? 'طلب' : 'بدهی'} ${money(p.balance)}`);

/** همهٔ اعداد گزارش از اینجا می‌آید تا صفحهٔ برنامه، HTML و PDF یکسان باشند. فقط دادهٔ همین سفر خوانده می‌شود. */
export function buildReport(state, tripId) {
  const trip = state.trips.find((t) => t.id === tripId);
  if (!trip) throw new Error('این سفر پیدا نشد');
  const person = (id) => state.people.find((p) => p.id === id);
  const name = (id) => (id === FUND ? fundName(trip) : fullName(person(id)));
  const cat = (id) => state.categories.find((c) => c.id === id)?.name || 'بدون دسته';
  const allExpenses = state.expenses.filter((e) => e.tripId === tripId);
  const payments = state.payments.filter((p) => p.tripId === tripId && p.status !== 'canceled');
  const valid = allExpenses.filter((e) => e.status !== 'canceled');
  const ledger = computeLedger(valid, payments);
  const ids = [...new Set([...trip.participants.filter((p) => !p.left).map((p) => p.personId), ...Object.keys(ledger.rows)])].filter((id) => id !== FUND);
  const people = ids.map((id) => {
    const r = ledger.rows[id] || { paid: 0, share: 0, sent: 0, received: 0, balance: 0 };
    const part = trip.participants.find((p) => p.personId === id);
    const deposit = payments.reduce((sum, x) => sum + (x.fromId === id && x.toId === FUND ? x.amount : 0) - (x.toId === id && x.fromId === FUND ? x.amount : 0), 0);
    return {
      id, name: name(id), weight: part?.weight ?? person(id)?.weight ?? 1, left: !!part?.left,
      share: r.share, paid: r.paid, deposit, sent: r.sent, received: r.received, balance: r.balance,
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
  const named = (p) => ({ ...p, from: name(p.fromId), to: name(p.toId) });
  const byDate = [...payments].sort((a, b) => a.date.localeCompare(b.date));
  const fundTx = byDate.filter((p) => p.fromId === FUND || p.toId === FUND).map(named);
  const deposits = fundTx.reduce((sum, p) => sum + (p.toId === FUND ? p.amount : 0), 0);
  const refunds = fundTx.reduce((sum, p) => sum + (p.fromId === FUND ? p.amount : 0), 0);
  const spent = valid.reduce((sum, e) => sum + (e.payerId === FUND ? e.amount : 0), 0);
  const settlements = byDate.filter((p) => p.fromId !== FUND && p.toId !== FUND).map(named);
  return {
    trip, people, expenses,
    payments: settlements,
    fund: { name: fundName(trip), tx: fundTx, deposits, refunds, spent, balance: deposits - refunds - spent, used: fundTx.length > 0 || spent > 0 },
    canceledCount: allExpenses.length - valid.length,
    summary: {
      participants: trip.participants.filter((p) => !p.left).length,
      expenseCount: valid.length,
      total: ledger.total,
      paymentsTotal: settlements.reduce((sum, p) => sum + p.amount, 0),
      debtors: people.filter((p) => p.status === 'debtor').length,
      creditors: people.filter((p) => p.status === 'creditor').length,
      remaining: remainingToSettle(ledger),
    },
  };
}
