import { toJalaali, toGregorian, jalaaliMonthLength } from 'jalaali-js';

const FA = '۰۱۲۳۴۵۶۷۸۹';
export const toFa = (v) => String(v).replace(/\d/g, (d) => FA[d]);
/** ارقام فارسی و عربی را به لاتین برمی‌گرداند. */
export const toEn = (s) =>
  String(s).replace(/[۰-۹]/g, (d) => FA.indexOf(d)).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660);
export const group = (n) => String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const num = (n) => toFa(group(n)).replace(/,/g, '٬');
export const money = (n) => `${num(n)} تومان`;
/** متن ورودی مبلغ را به عدد صحیح تبدیل می‌کند؛ نامعتبر: null */
export function parseAmount(text) {
  const clean = toEn(text).replace(/[,٬\s]/g, '');
  if (!/^\d+$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isSafeInteger(n) ? n : null;
}

const MONTHS = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
export { MONTHS, jalaaliMonthLength };
const pad = (n) => String(n).padStart(2, '0');
export const isoFromGregorian = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export function isoToday(now = new Date()) {
  return isoFromGregorian(now.getFullYear(), now.getMonth() + 1, now.getDate());
}
export function isoToJ(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return toJalaali(y, m, d);
}
export function jToIso(jy, jm, jd) {
  const g = toGregorian(jy, jm, jd);
  return isoFromGregorian(g.gy, g.gm, g.gd);
}
export function jDate(iso) {
  if (!iso) return '';
  const j = isoToJ(iso);
  return toFa(`${j.jd} ${MONTHS[j.jm - 1]} ${j.jy}`);
}
export function jShort(iso) {
  if (!iso) return '';
  const j = isoToJ(iso);
  return toFa(`${j.jd} ${MONTHS[j.jm - 1]}`);
}
export function jRange(a, b) {
  if (!b || a === b) return jDate(a);
  return `${jDate(a)} تا ${jDate(b)}`;
}
export function jDateTime(ts) {
  const d = new Date(ts);
  return `${jDate(isoToday(d))}، ساعت ${toFa(pad(d.getHours()))}:${toFa(pad(d.getMinutes()))}`;
}
export const fullName = (p) => (p ? `${p.firstName} ${p.lastName}`.trim() : 'نامشخص');
/** برای جست‌وجو: یکسان‌سازی ی و ک عربی و فاصله‌ها */
export const norm = (s) =>
  String(s || '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[‌\s]+/g, ' ').trim().toLowerCase();
