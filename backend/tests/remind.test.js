const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { local } = require('./cairo');
const ctx = vm.createContext({}); for (const f of ['core.js', 'remind.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx);
const plain = (x) => JSON.parse(JSON.stringify(x));
let n = 0; const check = (name, fn) => { fn(); n++; console.log('  ✓ ' + name); };

const cairo = (m, d, h, min = 0) => { let t = Date.UTC(2026, m - 1, d, h, min); return t - (local(t).day * 864e5 + local(t).min * 6e4 - t); }; // Cairo clock time to ms
const courses = [{ id: 'c1', old: false }, { id: 'c0', old: true }];
const task = (id, due, more = {}) => ({ id: 'w:' + id, c: 'c1', kind: 'task', t: 'Hw ' + id, due, ...more });
const notices = (items, now, state = {}, sent = {}) => plain(ctx.dueNotices(items, courses, state, now, local, sent));
const over = (items, now, state = {}) => { const o = ctx.overview(items, courses, state, now, local); return o && plain(o); };
const TEN = cairo(12, 25, 10);

check('10 AM is 10 AM in winter and in summer', () => {
  for (const [m, d] of [[12, 25], [7, 25], [4, 24], [10, 30]]) { // the last two are around the clock changes
    assert.ok(!ctx.isMorning(cairo(m, d, 9, 59), local)); assert.ok(ctx.isMorning(cairo(m, d, 10), local));
  }
  assert.ok(!ctx.isMorning(cairo(12, 25, 20), local)); // too late for a morning message
});

check('the overview lists every day, today with its time', () => {
  const o = over([task(2, cairo(12, 26, 23, 59)), task(1, cairo(12, 25, 23, 59)), task(3, cairo(12, 28, 9)), task(4, cairo(12, 28, 10)), task(5, null), task(6, cairo(12, 1, 9)), task(7, cairo(12, 2, 9))], TEN, { me: { name: 'Sam' } });
  assert.deepStrictEqual(o, { title: 'Good morning, Sam', body: 'Today: Hw 1, 11:59 PM\nTomorrow: Hw 2\nMon 28 Dec: Hw 3, Hw 4\n1 has no date · 2 are past their date' });
});

check('it stays quiet when only old homework is left, and shortens a long list', () => {
  assert.strictEqual(over([task(1, cairo(12, 1, 9))], TEN), null);
  assert.strictEqual(over([], TEN), null);
  const many = Array.from({ length: 10 }, (_, i) => task(i, TEN + (i + 1) * 864e5));
  assert.match(over(many, TEN).body, /\nand 3 more$/);
});

check("the day's study comes first, without the steps already ticked", () => {
  const today = local(TEN).day, card = (t, key, num, d = today) => ({ d, n: num, t, key, steps: [['v0', 'Watch the video'], ['n', 'Read the notes'], ['q0', 'Practice questions']] });
  const state = { plan: { id: 'p1' }, 'card:p1:b': card('Enzymes', 'b', 2), 'card:p1:a': card('Cells', 'a', 1), 'card:p1:z': card('Later', 'z', 1, today + 1), 'card:p0:x': card('Old plan', 'x', 1), 'step:a:v0': true, 'step:b:v0': true, 'step:b:n': true, 'step:b:q0': true };
  assert.strictEqual(over([], TEN, state).body, 'Study: Cells (read the notes, practice questions)');
  state['card:p1:p'] = { d: today, n: 3, kind: 'paper', c: 'c1', key: 'p-c1', t: 'Past paper 2', steps: [['2a', 'Solve it, timed']] }; state['card:p1:o'] = { d: today, n: 4, kind: 'own', key: 'o', t: 'Vocabulary', steps: [['a', 'Do it']] };
  state['course:c1'] = { name: 'Science' };
  assert.strictEqual(over([], TEN, state).body, 'Study: Cells (read the notes, practice questions), Science past paper 2, Vocabulary');
  assert.match(over([], TEN, Object.assign({ me: { from: 'Kim' } }, state)).body, /Vocabulary\n.*Kim/);
});

check('2 hours before, and once only', () => {
  const t = task(5, cairo(12, 26, 23, 59));
  assert.deepStrictEqual(notices([t], cairo(12, 26, 21, 58)), []);
  const [x] = notices([t], cairo(12, 26, 21, 59));
  assert.deepStrictEqual([x.title, x.keys], ['Hw 5 is due at 11:59 PM', ['w:5@' + t.due]]);
  assert.deepStrictEqual(notices([t], cairo(12, 26, 22, 4), {}, { [x.keys[0]]: 1 }), []);
  assert.deepStrictEqual(notices([t], cairo(12, 26, 23, 59)), []); // too late
});

check('never at night: it moves to 10 PM the evening before', () => {
  for (const [h, min] of [[2, 0], [8, 0], [9, 59]]) {
    const t = task(1, cairo(12, 26, h, min));
    assert.strictEqual(ctx.ringAt(t.due, local), cairo(12, 25, 22));
    assert.match(notices([t], cairo(12, 25, 22))[0].title, /due tomorrow at/);
  }
  assert.strictEqual(ctx.ringAt(cairo(12, 26, 10), local), cairo(12, 26, 8));
  assert.strictEqual(ctx.ringAt(cairo(12, 26, 1, 30), local), cairo(12, 25, 23, 30)); // 11:30 PM is not night yet
});

check('an alarm says the day as it is when it rings', () => {
  const ahead = (list, now) => JSON.parse(JSON.stringify(ctx.alarmsAhead(list, [], {}, now, local)));
  assert.deepStrictEqual(ahead([task(2, cairo(12, 27, 9)), task(1, cairo(12, 26, 23, 59))], cairo(12, 25, 12)), [{ at: cairo(12, 26, 21, 59), title: 'Hw 1 is due at 11:59 PM', body: 'Hw 1' }, { at: cairo(12, 26, 22), title: 'Hw 2 is due tomorrow at 9:00 AM', body: 'Hw 2' }]);
  assert.deepStrictEqual(ahead([task(1, cairo(12, 26, 18)), task(2, null), task(3, cairo(12, 1, 9))], cairo(12, 26, 17)), []); // its time has passed: the notification tells her
});

check('same time, one reminder; posted late, told at once', () => {
  const due = cairo(12, 26, 18);
  const [x] = notices([task(1, due), task(2, due)], cairo(12, 26, 17, 30));
  assert.deepStrictEqual([x.title, x.body, x.keys.length], ['2 things are due at 6:00 PM', 'Hw 1, Hw 2', 2]);
});

check('ticked, hidden, moved, handed in and old classes never ring; her own homework does', () => {
  const due = cairo(12, 26, 18), now = cairo(12, 26, 17), count = (i, s) => notices([i], now, s).length;
  assert.strictEqual(count(task(1, due), {}), 1);
  assert.strictEqual(count(task(1, due), { 'done:w:1': true }), 0);
  assert.strictEqual(count(task(1, due, { done: true }), {}), 0);
  assert.strictEqual(count(task(1, due, { done: true }), { 'done:w:1': false }), 1); // she unticked it
  assert.strictEqual(count(task(1, due, { also: ['w:9'] }), { 'done:w:9': true }), 0);
  assert.strictEqual(count(task(1, due), { 'edit:w:1': { hide: true } }), 0);
  assert.strictEqual(count(task(1, due), { 'edit:w:1': { kind: 'q' } }), 0);
  assert.strictEqual(count(task(1, due, { c: 'c0' }), {}), 0);
  assert.strictEqual(count(task(1, due, { c: 'c0' }), { 'course:c0': { old: false } }), 1);
  assert.strictEqual(notices([], now, { 'own:1': { c: 'c1', kind: 'task', t: 'From WhatsApp', due }, 'own:2': null })[0].title, 'From WhatsApp is due at 6:00 PM');
});

check("her date counts until the teacher changes theirs", () => {
  const teacher = cairo(12, 20, 18), hers = cairo(12, 26, 18), now = cairo(12, 26, 17), state = { 'date:w:1': { due: hers, was: teacher }, 'date:w:2': { due: hers, was: null } };
  assert.strictEqual(notices([task(1, teacher)], now, state).length, 1);
  assert.strictEqual(notices([task(1, cairo(12, 30, 18))], now, state).length, 0);
  assert.strictEqual(notices([task(2, null)], now, state).length, 1);
});
console.log(n + ' reminder checks passed');
