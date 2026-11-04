import { money, num, jDate, jRange, jDateTime, toFa } from '../core/format.js';
import { WEIGHT_RULE, balanceLabel } from './data.js';
import { FUND } from '../core/finance.js';
import { STATUS } from '../core/model.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** فایل HTML مستقل: بدون اسکریپت و وابستگی بیرونی، قابل ذخیره، چاپ و ارسال. */
export function reportHtml(r, now = Date.now()) {
  const s = r.summary;
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>گزارش مالی سفر ${esc(r.trip.name)}</title><style>
*{box-sizing:border-box}body{font:15px/1.7 Vazirmatn,Tahoma,"Segoe UI",sans-serif;color:#111;background:#fff;margin:0 auto;padding:20px 16px;max-width:880px}
h1{font-size:26px;margin:0}h2{font-size:18px;margin:28px 0 8px;border-bottom:2px solid #111;padding-bottom:4px}p{margin:4px 0}
.sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:14px 0}.sum div{border:1px solid #777;padding:8px 10px}.sum b{display:block;font-size:16px}
.total{border:2px solid #111;padding:10px 12px;font-size:18px;font-weight:700;margin-top:10px}
.wrap{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:14px}th,td{border:1px solid #777;padding:6px 8px;text-align:right;vertical-align:top}th{background:#eee}tr{break-inside:avoid}thead{display:table-header-group}
.num{white-space:nowrap}.small{font-size:13px;color:#333}li{margin:4px 0}ul{padding-inline-start:20px;margin:6px 0}
@media print{body{max-width:none;padding:0}.wrap{overflow:visible}h2{break-after:avoid}}
</style></head><body>
<h1>گزارش مالی سفر</h1><p style="font-size:19px;font-weight:700">${esc(r.trip.name)}</p>
<p>مقصد: ${esc(r.trip.destination)}</p><p>تاریخ سفر: ${jRange(r.trip.startDate, r.trip.endDate)}</p><p>وضعیت: ${STATUS[r.trip.status]}</p>
<div class="total">جمع کل هزینه‌ها: ${money(s.total)}</div>
<div class="sum">
<div>شرکت‌کنندگان<b>${toFa(s.participants)} نفر</b></div><div>تعداد هزینه‌ها<b>${toFa(s.expenseCount)}</b></div>
<div>پرداخت‌های ثبت‌شده<b>${money(s.paymentsTotal)}</b></div><div>بدهکاران<b>${toFa(s.debtors)} نفر</b></div>
<div>طلبکاران<b>${toFa(s.creditors)} نفر</b></div><div>باقی‌مانده برای تسویه<b>${money(s.remaining)}</b></div></div>
<h2>فهرست هزینه‌ها</h2>
${r.expenses.length ? `<div class="wrap"><table><thead><tr><th>ردیف</th><th>تاریخ</th><th>عنوان</th><th>دسته</th><th>مبلغ</th><th>پرداخت‌کننده</th></tr></thead><tbody>${r.expenses.map((e, i) => `<tr><td>${toFa(i + 1)}</td><td class="num">${jDate(e.date)}</td><td>${esc(e.title)}${e.notes ? `<div class="small">${esc(e.notes)}</div>` : ''}</td><td>${esc(e.category)}</td><td class="num">${money(e.amount)}</td><td>${esc(e.payer)}</td></tr>`).join('')}</tbody><tfoot><tr><th colspan="4">جمع کل</th><th class="num">${money(s.total)}</th><th></th></tr></tfoot></table></div>` : '<p>هزینه‌ای ثبت نشده است.</p>'}
${r.canceledCount ? `<p class="small">${toFa(r.canceledCount)} هزینهٔ لغوشده در این گزارش حساب نشده است.</p>` : ''}
<h2>پرداخت‌های ثبت‌شده</h2>
${r.payments.length ? `<div class="wrap"><table><thead><tr><th>تاریخ</th><th>پرداخت‌کننده</th><th>دریافت‌کننده</th><th>مبلغ</th><th>توضیحات</th></tr></thead><tbody>${r.payments.map((p) => `<tr><td class="num">${jDate(p.date)}</td><td>${esc(p.from)}</td><td>${esc(p.to)}</td><td class="num">${money(p.amount)}</td><td>${esc(p.notes)}</td></tr>`).join('')}</tbody></table></div>` : '<p>پرداختی ثبت نشده است.</p>'}
${r.fund.used ? `<h2>${esc(r.fund.name)}</h2>
<div class="sum"><div>جمع واریزها<b>${money(r.fund.deposits)}</b></div><div>هزینه از کارت<b>${money(r.fund.spent)}</b></div><div>برگشت به افراد<b>${money(r.fund.refunds)}</b></div><div>موجودی کارت<b>${r.fund.balance < 0 ? 'منفی ' : ''}${money(r.fund.balance)}</b></div></div>
${r.fund.tx.length ? `<div class="wrap"><table><thead><tr><th>تاریخ</th><th>نام</th><th>نوع</th><th>مبلغ</th><th>توضیحات</th></tr></thead><tbody>${r.fund.tx.map((p) => `<tr><td class="num">${jDate(p.date)}</td><td>${esc(p.toId === FUND ? p.from : p.to)}</td><td>${p.toId === FUND ? 'واریز به کارت' : 'برگشت از کارت'}</td><td class="num">${money(p.amount)}</td><td>${esc(p.notes)}</td></tr>`).join('')}</tbody></table></div>` : ''}` : ''}
<h2>سهم هر فرد</h2>
${r.fund.used
  ? `<div class="wrap"><table><thead><tr><th>نام</th><th>سهم</th><th>هزینهٔ پرداختی</th><th>واریز به کارت</th><th>مانده</th></tr></thead><tbody>${r.people.map((p) => `<tr><td>${esc(p.name)}</td><td class="num">${money(p.share)}</td><td class="num">${money(p.paid)}</td><td class="num">${money(p.deposit)}</td><td class="num"><b>${balanceLabel(p)}</b></td></tr>`).join('')}</tbody></table></div>
<p class="small">مانده = هزینهٔ پرداختی + واریز به کارت − سهم، با احتساب پرداخت‌های ثبت‌شده بین افراد.</p>`
  : `<div class="wrap"><table><thead><tr><th>نام</th><th>سهم</th></tr></thead><tbody>${r.people.map((p) => `<tr><td>${esc(p.name)}</td><td class="num">${money(p.share)}</td></tr>`).join('')}</tbody><tfoot><tr><th>جمع</th><th class="num">${money(s.total)}</th></tr></tfoot></table></div>`}
<p class="small">${WEIGHT_RULE}</p>
<p class="small" style="margin-top:24px">تهیه‌شده با سفریار، ${jDateTime(now)}</p>
</body></html>`;
}
