// تولید PDF واقعی با متن برداری و فونت جاسازی‌شده. pdf-lib فقط چیدمان یک تکه متن را انجام می‌دهد،
// پس جهت متن مخلوط (فارسی و عدد) و شکست خط و صفحه اینجا مدیریت می‌شود.
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { money, jDate, jRange, jDateTime, toFa } from '../core/format.js';
import { WEIGHT_RULE, balanceLabel } from './data.js';
import { FUND } from '../core/finance.js';
import { STATUS } from '../core/model.js';

const W = 595.28, H = 841.89, M = 36;
const BLACK = rgb(0, 0, 0), GREY = rgb(0.35, 0.35, 0.35), LINE = rgb(0.45, 0.45, 0.45), HEAD = rgb(0.9, 0.9, 0.9);
const LTR = /([0-9۰-۹٬,.:\/]*[0-9۰-۹][0-9۰-۹٬,.:\/]*|[A-Za-z][A-Za-z0-9 ._\-]*)/;
const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '«': '»', '»': '«' };
const clean = (s) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[‍‎‏]/g, '');

/** متن را به تکه‌هایی به ترتیب منطقی می‌شکند؛ هر تکه از راست به چپ کنار هم می‌نشیند. */
function runs(text) {
  // نیم‌فاصله تکهٔ مستقلی می‌سازد: حروف دو طرف به هم نمی‌چسبند و فاصلهٔ اضافه هم نمی‌ماند.
  return clean(text).split(LTR).filter((x) => x !== '').flatMap((t) => {
    const ltr = LTR.test(t) && t.match(LTR)[0] === t;
    return ltr ? [{ t, ltr }] : t.split('\u200c').filter(Boolean).map((p) => ({ t: p, ltr: false }));
  });
}
const visualRtl = (t) => t.replace(/[()[\]«»]/g, (c) => MIRROR[c]);

export async function reportPdf(r, fonts, now = Date.now()) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`گزارش مالی سفر ${r.trip.name}`);
  doc.setCreator('Safaryar'); doc.setProducer('Safaryar');
  const reg = await doc.embedFont(fonts.regular, { subset: true });
  const bold = await doc.embedFont(fonts.bold, { subset: true });
  let page, y;
  const newPage = () => { page = doc.addPage([W, H]); y = H - M; };
  newPage();
  // fontkit رقم فارسی را خط عربی می‌بیند و وارونه می‌چیند؛ پس پیشاپیش وارونه می‌شود تا درست درآید.
  const seg = (t, ltr) => (!ltr ? visualRtl(t) : /[۰-۹]/.test(t) ? [...t].reverse().join('') : t);
  const widthOf = (text, size, font = reg) => runs(text).reduce((s, x) => s + font.widthOfTextAtSize(seg(x.t, x.ltr), size), 0);
  /** متن راست‌چین: right لبهٔ راست است و baseline خط پایه. */
  function rtl(text, right, baseline, size = 10, font = reg, color = BLACK) {
    let x = right;
    for (const part of runs(text)) {
      const s = seg(part.t, part.ltr);
      const w = font.widthOfTextAtSize(s, size);
      x -= w;
      if (s.trim()) page.drawText(s, { x, y: baseline, size, font, color });
    }
  }
  function wrap(text, width, size = 10, font = reg) {
    const lines = [];
    let cur = '';
    for (const word of clean(text).split(' ')) {
      const next = cur ? `${cur} ${word}` : word;
      if (widthOf(next, size, font) <= width || !cur) cur = next;
      else { lines.push(cur); cur = word; }
    }
    if (cur) lines.push(cur);
    // کلمهٔ بلندتر از ستون بریده می‌شود تا از جدول بیرون نزند.
    return lines.flatMap((l) => {
      if (widthOf(l, size, font) <= width) return [l];
      const out = []; let c = '';
      for (const ch of l) { if (widthOf(c + ch, size, font) > width && c) { out.push(c); c = ch; } else c += ch; }
      if (c) out.push(c);
      return out;
    });
  }
  const ensure = (h) => { if (y - h < M + 22) { newPage(); return true; } return false; };
  function heading(t) {
    ensure(70);
    y -= 14;
    rtl(t, W - M, y - 12, 13, bold);
    y -= 19;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1.4, color: BLACK });
    y -= 6;
  }
  function paragraph(t, size = 9.5, font = reg, color = GREY) {
    for (const l of wrap(t, W - 2 * M, size, font)) { ensure(size + 6); rtl(l, W - M, y - size, size, font, color); y -= size + 5; }
  }
  /** columns: [{title, w, bold?}] به ترتیب از راست. ردیف هرگز بین دو صفحه شکسته نمی‌شود. */
  function table(columns, rows) {
    const LH = 13, PAD = 4, size = 9;
    const total = columns.reduce((s, c) => s + c.w, 0);
    const scale = (W - 2 * M) / total;
    const cols = columns.map((c) => ({ ...c, w: c.w * scale }));
    const drawRow = (cells, opts = {}) => {
      const laid = cells.map((c, i) => {
        const parts = Array.isArray(c) ? c : [c];
        return parts.flatMap((p) => wrap(p, cols[i].w - 2 * PAD, size, opts.head || cols[i].bold ? bold : reg));
      });
      const h = Math.max(...laid.map((l) => l.length)) * LH + 2 * PAD;
      if (!opts.head && ensure(h)) drawRow(columns.map((c) => c.title), { head: true });
      if (opts.head) ensure(h + 30);
      let right = W - M;
      cols.forEach((col, i) => {
        page.drawRectangle({ x: right - col.w, y: y - h, width: col.w, height: h, borderColor: LINE, borderWidth: 0.6, color: opts.head ? HEAD : undefined });
        laid[i].forEach((line, k) => rtl(line, right - PAD, y - PAD - (k + 1) * LH + 3.5, size, opts.head || col.bold ? bold : reg));
        right -= col.w;
      });
      y -= h;
    };
    drawRow(columns.map((c) => c.title), { head: true });
    rows.forEach((row) => drawRow(row));
    y -= 6;
  }

  const s = r.summary;
  rtl('گزارش مالی سفر', W - M, y - 20, 20, bold); y -= 30;
  rtl(r.trip.name, W - M, y - 14, 14, bold); y -= 21;
  for (const line of [`مقصد: ${r.trip.destination}`, `تاریخ سفر: ${jRange(r.trip.startDate, r.trip.endDate)}`, `وضعیت: ${STATUS[r.trip.status]}`]) {
    rtl(line, W - M, y - 10, 10.5); y -= 16;
  }
  y -= 4;
  page.drawRectangle({ x: M, y: y - 30, width: W - 2 * M, height: 30, borderColor: BLACK, borderWidth: 1.6 });
  rtl(`جمع کل هزینه‌ها: ${money(s.total)}`, W - M - 10, y - 20, 13, bold);
  y -= 38;
  table([{ title: 'شرکت‌کنندگان', w: 1 }, { title: 'تعداد هزینه‌ها', w: 1 }, { title: 'بدهکاران', w: 1 }, { title: 'طلبکاران', w: 1 }, { title: 'پرداخت‌های ثبت‌شده', w: 1.5 }, { title: 'باقی‌مانده برای تسویه', w: 1.5 }],
    [[`${toFa(s.participants)} نفر`, toFa(s.expenseCount), `${toFa(s.debtors)} نفر`, `${toFa(s.creditors)} نفر`, money(s.paymentsTotal), money(s.remaining)]]);

  heading('فهرست هزینه‌ها');
  if (r.expenses.length) {
    table([{ title: 'ردیف', w: 0.6 }, { title: 'تاریخ', w: 1.3 }, { title: 'عنوان', w: 2.4 }, { title: 'دسته', w: 1.5 }, { title: 'مبلغ', w: 1.5, bold: true }, { title: 'پرداخت‌کننده', w: 1.6 }],
      r.expenses.map((e, i) => [toFa(i + 1), jDate(e.date), e.notes ? [e.title, e.notes] : e.title, e.category, money(e.amount), e.payer]));
    ensure(26);
    rtl(`جمع کل هزینه‌ها: ${money(s.total)}`, W - M, y - 12, 11, bold);
    y -= 20;
  } else paragraph('هزینه‌ای ثبت نشده است.');
  if (r.canceledCount) paragraph(`${toFa(r.canceledCount)} هزینهٔ لغوشده در این گزارش حساب نشده است.`);

  heading('پرداخت‌های ثبت‌شده');
  if (r.payments.length) {
    table([{ title: 'تاریخ', w: 1.3 }, { title: 'پرداخت‌کننده', w: 1.8 }, { title: 'دریافت‌کننده', w: 1.8 }, { title: 'مبلغ', w: 1.5, bold: true }, { title: 'توضیحات', w: 2 }],
      r.payments.map((p) => [jDate(p.date), p.from, p.to, money(p.amount), p.notes || '']));
  } else paragraph('پرداختی ثبت نشده است.');

  if (r.fund.used) {
    heading(r.fund.name);
    table([{ title: 'جمع واریزها', w: 1 }, { title: 'هزینه از کارت', w: 1 }, { title: 'برگشت به افراد', w: 1 }, { title: 'موجودی کارت', w: 1, bold: true }],
      [[money(r.fund.deposits), money(r.fund.spent), money(r.fund.refunds), `${r.fund.balance < 0 ? 'منفی ' : ''}${money(r.fund.balance)}`]]);
    if (r.fund.tx.length) {
      table([{ title: 'تاریخ', w: 1.3 }, { title: 'نام', w: 1.9 }, { title: 'نوع', w: 1.3 }, { title: 'مبلغ', w: 1.5, bold: true }, { title: 'توضیحات', w: 1.8 }],
        r.fund.tx.map((x) => [jDate(x.date), x.toId === FUND ? x.from : x.to, x.toId === FUND ? 'واریز به کارت' : 'برگشت از کارت', money(x.amount), x.notes || '']));
    }
  }

  heading('سهم هر فرد');
  if (r.fund.used) {
    table([{ title: 'نام', w: 2 }, { title: 'سهم', w: 1.4 }, { title: 'هزینهٔ پرداختی', w: 1.4 }, { title: 'واریز به کارت', w: 1.4 }, { title: 'مانده', w: 1.6, bold: true }],
      r.people.map((x) => [x.name, money(x.share), money(x.paid), money(x.deposit), balanceLabel(x)]));
    paragraph('مانده = هزینهٔ پرداختی + واریز به کارت − سهم، با احتساب پرداخت‌های ثبت‌شده بین افراد.');
  } else {
    table([{ title: 'نام', w: 3 }, { title: 'سهم', w: 2, bold: true }],
      [...r.people.map((x) => [x.name, money(x.share)]), ['جمع', money(s.total)]]);
  }
  paragraph(WEIGHT_RULE);

  const pages = doc.getPages();
  pages.forEach((pg, i) => {
    page = pg;
    rtl(`صفحه ${toFa(i + 1)} از ${toFa(pages.length)}`, W - M, 20, 8.5, reg, GREY);
    const stamp = `سفریار، ${jDateTime(now)}`;
    rtl(stamp, M + widthOf(stamp, 8.5), 20, 8.5, reg, GREY);
  });
  return doc.save();
}
