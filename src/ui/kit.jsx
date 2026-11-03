import { h, createContext } from 'preact';
import { useContext, useRef, useState, useEffect } from 'preact/hooks';
import { X, ChevronRight, ChevronLeft, Check, Minus, Plus } from 'lucide-preact';
import { toFa, toEn, num, group, parseAmount, isoToJ, jToIso, MONTHS, jalaaliMonthLength, jDate, isoToday } from '../core/format.js';

export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

export function Field({ label, error, hint, children, id }) {
  return (
    <div class={`field${error ? ' has-error' : ''}`} data-field={id}>
      {label && <label class="field-label">{label}</label>}
      {children}
      {error ? <p class="field-error" role="alert">{error}</p> : hint ? <p class="field-hint">{hint}</p> : null}
    </div>
  );
}
export const Text = ({ value, onInput, ...rest }) => (
  <input class="input" value={value} onInput={(e) => onInput(e.currentTarget.value)} autocomplete="off" {...rest} />
);
export const Area = ({ value, onInput, ...rest }) => (
  <textarea class="input" rows={2} value={value} onInput={(e) => onInput(e.currentTarget.value)} {...rest} />
);
export const Select = ({ value, onChange, children, ...rest }) => (
  <select class="input select" value={value} onChange={(e) => onChange(e.currentTarget.value)} {...rest}>{children}</select>
);

/** ورودی مبلغ: کیبورد عددی، پذیرش رقم فارسی و لاتین و جداکنندهٔ هزارگان هنگام تایپ */
export function MoneyInput({ value, onChange, ...rest }) {
  const shown = value == null || value === '' ? '' : toFa(group(value));
  return (
    <div class="money-input">
      <input class="input" inputmode="numeric" dir="ltr" value={shown} placeholder="۰" autocomplete="off"
        onInput={(e) => {
          const raw = toEn(e.currentTarget.value).replace(/\D/g, '').slice(0, 13);
          const n = raw ? parseAmount(raw) : '';
          onChange(n);
          e.currentTarget.value = n === '' ? '' : toFa(group(n));
        }} {...rest} />
      <span>تومان</span>
    </div>
  );
}
export function Stepper({ value, onChange, min = 1, max = 1000, label }) {
  const v = Number(value) || min;
  return (
    <div class="stepper" role="group" aria-label={label}>
      <button type="button" class="step-btn" aria-label="افزایش" disabled={v >= max} onClick={() => onChange(v + 1)}><Plus size={18} /></button>
      <input inputmode="numeric" aria-label={label} value={toFa(value)} onInput={(e) => {
        const raw = toEn(e.currentTarget.value).replace(/\D/g, '');
        onChange(raw === '' ? '' : Math.min(Number(raw), max));
      }} onBlur={() => { if (value === '' || value < min) onChange(min); }} />
      <button type="button" class="step-btn" aria-label="کاهش" disabled={v <= min} onClick={() => onChange(v - 1)}><Minus size={18} /></button>
    </div>
  );
}
export function Check2({ on, children, onClick, side, disabled }) {
  return (
    <button type="button" class={`check-row${on ? ' on' : ''}`} role="checkbox" aria-checked={on} disabled={disabled} onClick={onClick}>
      <span class="check-box">{on && <Check size={16} strokeWidth={3} />}</span>
      <span class="check-main">{children}</span>
      {side && <span class="check-side">{side}</span>}
    </button>
  );
}
export const Chip = ({ on, onClick, children, ...rest }) => (
  <button type="button" class={`chip${on ? ' on' : ''}`} aria-pressed={!!on} onClick={onClick} {...rest}>{children}</button>
);
export const Empty = ({ icon: I, title, body, action, onAction }) => (
  <div class="empty">
    {I && <I size={34} strokeWidth={1.6} />}
    <h3>{title}</h3>
    {body && <p>{body}</p>}
    {action && <button class="btn primary" onClick={onAction}>{action}</button>}
  </div>
);

export function Sheet({ title, children, footer, onClose, tall }) {
  const ref = useRef();
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div class="overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class={`sheet${tall ? ' tall' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <header class="sheet-head">
          <h2>{title}</h2>
          <button class="icon-btn" aria-label="بستن" onClick={onClose}><X size={22} /></button>
        </header>
        <div class="sheet-body">{children}</div>
        {footer && <footer class="sheet-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function DateField({ value, onChange, placeholder = 'انتخاب تاریخ', clearable, ...rest }) {
  const { open } = useApp();
  return (
    <div class="date-field">
      <button type="button" class={`input date-btn${value ? '' : ' muted'}`} onClick={() => open('date', { value, onPick: onChange })} {...rest}>
        {value ? jDate(value) : placeholder}
      </button>
      {clearable && value && <button type="button" class="icon-btn" aria-label="پاک کردن تاریخ" onClick={() => onChange('')}><X size={18} /></button>}
    </div>
  );
}

export function DatePicker({ value, onPick, onClose }) {
  const start = isoToJ(value || isoToday());
  const [jy, setY] = useState(start.jy);
  const [jm, setM] = useState(start.jm);
  const selected = value ? isoToJ(value) : null;
  const today = isoToJ(isoToday());
  const len = jalaaliMonthLength(jy, jm);
  // ستون شنبه تا جمعه؛ getDay میلادی: یکشنبه=۰
  const first = (new Date(`${jToIso(jy, jm, 1)}T12:00:00`).getDay() + 1) % 7;
  const move = (d) => {
    let m = jm + d, y = jy;
    if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
    setM(m); setY(y);
  };
  return (
    <Sheet title="انتخاب تاریخ" onClose={onClose}>
      <div class="cal-head">
        <button class="icon-btn" aria-label="ماه قبل" onClick={() => move(-1)}><ChevronRight size={22} /></button>
        <strong>{MONTHS[jm - 1]} {toFa(jy)}</strong>
        <button class="icon-btn" aria-label="ماه بعد" onClick={() => move(1)}><ChevronLeft size={22} /></button>
      </div>
      <div class="cal-grid">
        {['ش','ی','د','س','چ','پ','ج'].map((d) => <span class="cal-dow">{d}</span>)}
        {Array.from({ length: first }, () => <span />)}
        {Array.from({ length: len }, (_, i) => {
          const d = i + 1;
          const isSel = selected && selected.jy === jy && selected.jm === jm && selected.jd === d;
          const isToday = today.jy === jy && today.jm === jm && today.jd === d;
          return <button type="button" class={`cal-day${isSel ? ' sel' : ''}${isToday ? ' today' : ''}`} onClick={() => { onPick(jToIso(jy, jm, d)); onClose(); }}>{toFa(d)}</button>;
        })}
      </div>
      <button class="btn ghost wide" onClick={() => { onPick(isoToday()); onClose(); }}>امروز</button>
    </Sheet>
  );
}

export function Confirm({ title, body, action, danger, onYes, onClose }) {
  return (
    <div class="overlay center">
      <div class="dialog" role="alertdialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {body && <p>{body}</p>}
        <div class="dialog-actions">
          <button class={`btn ${danger ? 'danger' : 'primary'}`} onClick={() => { onClose(); onYes(); }}>{action}</button>
          <button class="btn ghost" onClick={onClose}>انصراف</button>
        </div>
      </div>
    </div>
  );
}

/** قفل ارسال: لمس دوباره تا پایان عملیات و کمی بعد از آن نادیده گرفته می‌شود. */
export function useOnce(ms = 350) {
  const busy = useRef(false);
  return (fn) => (...args) => {
    if (busy.current) return;
    busy.current = true;
    setTimeout(() => { busy.current = false; }, ms);
    return fn(...args);
  };
}
/** خطاهای اعتبارسنجی را به فیلد مربوط وصل می‌کند. */
export function useErrors() {
  const [err, setErr] = useState(null);
  const { toast } = useApp();
  const guard = (fn) => {
    try { setErr(null); return fn(); }
    catch (e) {
      if (!e.validation) { toast(e.message || 'عملیات انجام نشد', 'error'); return undefined; }
      setErr({ field: e.field, message: e.message });
      if (!e.field) toast(e.message, 'error');
      setTimeout(() => document.querySelector('.field.has-error')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30);
      return undefined;
    }
  };
  return { of: (f) => (err?.field === f ? err.message : null), guard, clear: () => setErr(null) };
}

export function Balance({ value }) {
  if (value === 0) return <span class="bal zero"><Check size={15} strokeWidth={3} /> تسویه</span>;
  return value > 0
    ? <span class="bal plus">طلبکار {num(value)}</span>
    : <span class="bal minus">بدهکار {num(value)}</span>;
}
