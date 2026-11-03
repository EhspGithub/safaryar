import * as M from './model.js';
import { isoToday } from './format.js';

/** سناریوی مرجع مریوان را با همان عملیات واقعی برنامه ثبت می‌کند. */
export function addSampleTrip(s) {
  const today = isoToday();
  const ensure = (st, firstName, lastName, weight) => {
    const found = M.findDuplicatePerson(st, { firstName, lastName });
    return found ? st : M.savePerson(st, { firstName, lastName, weight });
  };
  s = ensure(s, 'علی', 'حسن‌پور', 1);
  s = ensure(s, 'رضا', 'احمدی', 1);
  s = ensure(s, 'محسن', 'محمدی', 1);
  const id = (f, l) => M.findDuplicatePerson(s, { firstName: f, lastName: l }).id;
  const [a, r, m] = [id('علی', 'حسن‌پور'), id('رضا', 'احمدی'), id('محسن', 'محمدی')];
  const tripId = M.newId('t');
  s = M.saveTrip(s, { newId: tripId, name: 'سفر نمونه مریوان', destination: 'مریوان، دریاچه زریبار', startDate: today, notes: 'سفر نمونه؛ می‌توانید آن را لغو کنید.' });
  s = M.addParticipants(s, tripId, [a, r, m]);
  const add = (title, categoryId, amount, payerId, beneficiaryIds) => {
    s = M.saveExpense(s, { tripId, title, categoryId, amount, payerId, date: today, beneficiaryIds });
  };
  add('شام و خرید اول سفر', 'cat_1', 900000, a, [a, r, m]);
  add('اجاره قایق', 'cat_5', 400000, r, [a, r]);
  add('سوخت', 'cat_6', 300000, m, [r, m]);
  return { state: s, tripId };
}
