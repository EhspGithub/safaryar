import { h } from 'preact';
import { useState, useRef, useEffect, useMemo } from 'preact/hooks';
import { Home, Map as MapIcon, ReceiptText as Receipt, FileText, Menu, ChevronRight, CheckCircle2, AlertCircle } from 'lucide-preact';
import { AppCtx, Confirm, DatePicker } from './kit.jsx';
import { PersonForm, ItemForm, TripForm, ParticipantPicker, TripItemsPicker, ExpenseForm, ExpenseView, PaymentForm } from './forms.jsx';
import { Dashboard, Trips, TripDetail, People, PersonDetail, Items, Expenses, Report, More, Settings } from './screens.jsx';
import { createStore } from '../core/storage.js';
import { fileSystem, onBack, exitApp } from '../core/platform.js';
import { toFa } from '../core/format.js';
import regUrl from '../../node_modules/vazirmatn/fonts/ttf/Vazirmatn-Regular.ttf?inline';
import boldUrl from '../../node_modules/vazirmatn/fonts/ttf/Vazirmatn-Bold.ttf?inline';

const SCREENS = {
  dashboard: [Dashboard, 'سفریار'], trips: [Trips, 'سفرها'], trip: [TripDetail, 'جزئیات سفر'], expenses: [Expenses, 'هزینه‌ها'],
  report: [Report, 'گزارش‌گیری و تسویه‌حساب'], more: [More, 'بیشتر'], people: [People, 'افراد'], person: [PersonDetail, 'پرونده فرد'],
  items: [Items, 'وسایل'], settings: [Settings, 'تنظیمات و پشتیبان‌گیری'],
};
const OVERLAYS = { person: PersonForm, item: ItemForm, trip: TripForm, participants: ParticipantPicker, tripItems: TripItemsPicker, expense: ExpenseForm, expenseView: ExpenseView, payment: PaymentForm, date: DatePicker, confirm: Confirm };
const NAV = [['dashboard', Home, 'خانه'], ['trips', MapIcon, 'سفرها'], ['expenses', Receipt, 'هزینه‌ها'], ['report', FileText, 'گزارش'], ['more', Menu, 'بیشتر']];
const MORE = ['people', 'person', 'items', 'settings'];

const decode = (dataUrl) => {
  const bin = atob(dataUrl.split(',')[1]);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

export function App() {
  const store = useMemo(() => createStore(fileSystem()), []);
  const [state, setState] = useState(null);
  const [fatal, setFatal] = useState(null);
  const stateRef = useRef(null);
  const [stack, setStack] = useState([{ name: 'dashboard', params: {} }]);
  const [overlays, setOverlays] = useState([]);
  const [toastMsg, setToast] = useState(null);
  const toastTimer = useRef();
  const memo = useRef({});
  const backRef = useRef();
  const keyRef = useRef(0);
  const mainRef = useRef();

  const toast = (text, kind = 'ok') => {
    clearTimeout(toastTimer.current);
    setToast({ text, kind });
    toastTimer.current = setTimeout(() => setToast(null), kind === 'error' ? 5000 : 2600);
  };
  const persist = (next) => store.save(next).catch(() => toast('ذخیره‌سازی انجام نشد؛ حافظهٔ گوشی را بررسی و دوباره تلاش کنید', 'error'));
  useEffect(() => {
    store.load().then(({ state: s, recovered }) => {
      stateRef.current = s; setState(s);
      if (recovered) toast('اطلاعات از آخرین نسخهٔ سالم بازیابی شد');
    }).catch((e) => setFatal(e.message));
  }, []);

  const api = {
    state, memo, toast,
    /** act: تغییر کامل یا هیچ؛ اگر fn خطا بدهد، وضعیت و فایل دست‌نخورده می‌مانند. */
    act(fn) { const next = fn(stateRef.current); stateRef.current = next; setState(next); persist(next); return next; },
    replaceAll(next) { stateRef.current = next; setState(next); persist(next); setStack([{ name: 'dashboard', params: {} }]); },
    go(name, params = {}) { setStack((s) => [...s, { name, params }]); mainRef.current?.scrollTo(0, 0); },
    open(type, props = {}) { setOverlays((o) => [...o, { type, props, key: ++keyRef.current }]); },
    leaveTrip(id) { setStack((s) => { const k = s.filter((x) => x.params.id !== id && x.params.tripId !== id); return k.length ? k : [{ name: 'dashboard', params: {} }]; }); },
    loadPdfFonts: async () => ({ regular: decode(regUrl), bold: decode(boldUrl) }),
  };
  const closeTop = () => setOverlays((o) => o.slice(0, -1));
  const back = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  backRef.current = () => {
    if (overlays.length) closeTop();
    else if (stack.length > 1) back();
    else if (stack[0].name !== 'dashboard') setStack([{ name: 'dashboard', params: {} }]);
    else exitApp();
  };
  useEffect(() => { onBack(() => backRef.current()); }, []);

  if (fatal) return <div class="fatal"><h1>اطلاعات باز نشد</h1><p>{fatal}</p><p>اگر فایل پشتیبان دارید، پس از نصب دوبارهٔ برنامه آن را بازیابی کنید.</p></div>;
  if (!state) return <div class="splash" role="status"><span class="brand">سفریار</span></div>;

  const top = stack[stack.length - 1];
  const [Screen, title] = SCREENS[top.name];
  const rootTab = (name) => { setStack([{ name, params: {} }]); setOverlays([]); mainRef.current?.scrollTo(0, 0); };
  const active = MORE.includes(stack[0].name) || MORE.includes(top.name) ? 'more' : top.name === 'trip' ? (stack[0].name === 'dashboard' ? 'dashboard' : 'trips') : stack[0].name;
  return (
    <AppCtx.Provider value={api}>
      <div class="shell">
        <header class={`topbar${top.name === 'dashboard' ? ' home' : ''}`}>
          {stack.length > 1 && <button class="icon-btn on-dark" aria-label="بازگشت" onClick={back}><ChevronRight size={26} /></button>}
          <h1 class={top.name === 'dashboard' ? 'brand' : ''}>{title}</h1>
          <span class="ver">نسخه {toFa(__APP_VERSION__)}</span>
        </header>
        <main ref={mainRef} class="main" key={stack.length + top.name + JSON.stringify(top.params)}><Screen {...top.params} /></main>
        <nav class="tabbar" aria-label="منوی اصلی">
          {NAV.map(([name, Icon, label]) => (
            <button key={name} class={active === name ? 'on' : ''} aria-current={active === name ? 'page' : undefined} onClick={() => rootTab(name)}>
              <span class="tab-ic"><Icon size={22} /></span>{label}
            </button>
          ))}
        </nav>
        {overlays.map((o) => {
          const C = OVERLAYS[o.type];
          const close = () => setOverlays((list) => list.filter((x) => x.key !== o.key));
          return <C key={o.key} {...o.props} onClose={close} />;
        })}
        {toastMsg && <div class={`toast ${toastMsg.kind}`} role="status">{toastMsg.kind === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}{toastMsg.text}</div>}
      </div>
    </AppCtx.Provider>
  );
}
