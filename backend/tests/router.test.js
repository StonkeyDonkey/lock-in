// The whole server on fake Google services.
const assert = require('node:assert'), crypto = require('node:crypto');
const { createContext } = require('./fakeAppsScript');
let n = 0; const check = (name, fn) => { fn(); n++; console.log('  ✓ ' + name); };

const NOW = Date.parse('2026-12-25T08:00:00Z'), MIN = 6e4, DAY = 864e5; // 10:00 in Cairo
const iso = (daysAgo) => new Date(NOW - daysAgo * DAY).toISOString();
const post = (id, title, more = {}) => ({ id, title, creationTime: iso(2), materials: [{ driveFile: { driveFile: { id: 'f' + id, title: title + '.pdf' } } }], ...more });
const cls = (id, name, more = {}) => ({ id, name, creationTime: iso(60), topics: [], work: [], materials: [post(id + '1', 'Cells'), post(id + '2', 'Forces'), post(id + '3', 'Acids')], ...more });

function start(classes = [cls('11', 'Science A'), cls('22', 'English B')]) {
  const gs = createContext(); gs._now = NOW; gs._classes = classes; gs.console.error = () => {};
  gs.turnOn(); gs.newLink();
  const key = gs._alert.split('#key=')[1];
  const ask = (body, k = key) => gs.post({ key: k, action: 'sync', ...body });
  const get = (body) => { const r = ask(body); assert.ok(r.ok, r.error); return r.data; };
  const later = (ms) => { gs._now += ms; delete gs._cache.reading; };
  return { gs, key, ask, get, later };
}
const ids = (d, c) => d.items.filter((i) => i.c === c).map((i) => i.id).sort();
const val = (d) => Object.fromEntries(d.rows.map((r) => [r[0], r[2]]));

check('only the current private link gets in, and only its hash is kept', () => {
  const { gs, key, ask } = start();
  assert.ok(ask({}).ok);
  for (const k of ['', 'x', key.slice(1), key + 'a', null, 5, undefined]) assert.strictEqual(gs.post({ action: 'sync', key: k }).error, 'signed_out');
  assert.ok(!JSON.stringify([gs._props, gs._sheets.State._rows]).includes(key));
  gs.newLink();
  assert.strictEqual(ask({}).error, 'signed_out');
  for (const bad of ['', 'nonsense', 'null', '[]']) assert.strictEqual(gs.post(bad).ok, false);
  delete gs._props.KEY_HASH;
  assert.strictEqual(gs.post({ action: 'sync', key: '' }).error, 'signed_out');
});

check('every page is read, and an unchanged copy is not sent twice', () => {
  const { get, later, gs } = start();
  const a = get({});
  assert.strictEqual(a.items.length, 6); assert.deepStrictEqual(a.courses.map((c) => c.name), ['Science A', 'English B']); assert.strictEqual(a.synced, NOW);
  assert.strictEqual(get({ version: a.version }).items, undefined);
  later(15 * MIN); gs.tick();
  const b = get({ version: a.version });
  assert.deepStrictEqual([b.items, b.synced], [undefined, NOW + 15 * MIN]);
  gs._classes[0].materials.push(post('new', 'Waves')); later(15 * MIN); gs.tick();
  assert.strictEqual(get({ version: a.version }).items.length, 7);
});

check('a post a teacher deletes goes, and what she did to it stays', () => {
  const { get, later, gs } = start();
  get({ changes: [['done:m:111:f111', NOW, true]] });
  gs._classes[0].materials.shift(); later(15 * MIN); gs.tick();
  const d = get({});
  assert.strictEqual(ids(d, '11').length, 2); assert.strictEqual(val(d)['done:m:111:f111'], true);
});

check("Google failing halfway empties nothing, and the other classes still update", () => {
  const { get, later, gs } = start();
  gs._classes[0].materials.shift(); gs._classes[1].materials.shift();
  gs._fail = (id, part) => id === '11' && part === 'submissions'; later(15 * MIN); gs.tick();
  let d = get({});
  assert.deepStrictEqual([ids(d, '11').length, ids(d, '22').length, d.synced], [3, 2, NOW]);
  gs._fail = () => true; later(15 * MIN); gs.tick();
  d = get({}); assert.strictEqual(d.items.length, 5);
  const keep = gs._classes; gs._fail = null; gs._classes = []; later(15 * MIN); gs.tick(); // an empty answer is a fault, not the truth
  d = get({}); assert.deepStrictEqual([d.items.length, d.courses.some((c) => c.old)], [5, false]);
  gs._classes = keep; later(15 * MIN); gs.tick();
  d = get({}); assert.deepStrictEqual([d.items.length, d.synced], [4, NOW + 60 * MIN]);
});

check('an archived class becomes an old one with its files, and comes back', () => {
  const { get, later, gs } = start(), all = gs._classes;
  gs._classes = all.slice(0, 1); later(15 * MIN); gs.tick();
  let d = get({}); assert.deepStrictEqual([d.courses.find((c) => c.id === '22').old, ids(d, '22').length], [true, 3]);
  gs._classes = all; later(15 * MIN); gs.tick();
  d = get({}); assert.strictEqual(d.courses.find((c) => c.id === '22').old, false);
});

check('old classes are read once a day; a class with nothing in it yet is not old', () => {
  const old = cls('33', 'Chemistry', { materials: [post('x', 'Salts', { creationTime: iso(120) })] }), empty = cls('44', 'New one', { materials: [], creationTime: iso(200) });
  const { get, later, gs } = start([cls('11', 'Science A'), old, empty]);
  assert.deepStrictEqual(get({}).courses.map((c) => c.old), [false, true, false]);
  const read = []; gs._fail = (id, part) => { if (part === 'topics') read.push(id); return false; };
  later(15 * MIN); gs.tick(); assert.deepStrictEqual(read, ['11', '44']);
  later(DAY); gs.tick(); assert.deepStrictEqual(read, ['11', '44', '11', '33', '44']);
});

check('newest change wins, whichever arrives first, and the loser is told', () => {
  const { get } = start();
  get({ changes: [['known:t1', NOW - 5000, 'got'], ['done:w:1', NOW - 10, true]] });
  const late = get({ after: 99, changes: [['known:t1', NOW - 9000, 'new']] }); // a tablet that was offline
  assert.strictEqual(val(late)['known:t1'], 'got');
  const next = get({ after: 2, changes: [['known:t1', NOW - 1000, 'some']] });
  assert.deepStrictEqual([val(next), next.last], [{ 'known:t1': 'some' }, 3]);
  assert.deepStrictEqual([val(get({ after: 2 })), get({ after: 3 }).rows], [{ 'known:t1': 'some' }, []]);
  assert.strictEqual(get({ after: 0 }).rows.length, 2);
});

check('a clock that runs ahead does not win forever', () => {
  const { get, later } = start();
  get({ changes: [['me', NOW + 30 * DAY, { name: 'A' }]] }); later(MIN);
  assert.deepStrictEqual(val(get({ changes: [['me', NOW + MIN, { name: 'B' }]] })), { me: { name: 'B' } });
});

check('text that looks like a formula or a number comes back as it was', () => {
  const { get } = start(), changes = [['edit:w:1', NOW, { t: '=1+1' }], ['known:a', NOW, null], ['known:b', NOW, false], ['known:c', NOW, 5], ['known:d', NOW, "'x"], ['own:1', NOW, { t: '<b>hi</b> نص' }]];
  assert.deepStrictEqual(val(get({ changes })), Object.fromEntries(changes.map((c) => [c[0], c[2]])));
});

check('a new exam plan: many changes at once, over old ones', () => {
  const { get } = start(), plan = (v) => Array.from({ length: 200 }, (_, i) => ['card:p:' + i, NOW + v, v]);
  get({ changes: [['me', NOW, 1], ...plan(1)] });
  const d = get({ after: 201, changes: [...plan(2), ['plan', NOW, 'x']] });
  assert.deepStrictEqual([d.rows.length, d.last, new Set(d.rows.map((r) => r[2]))], [201, 402, new Set([2, 'x'])]);
  assert.deepStrictEqual([get({}).rows.length, val(get({})).me], [202, 1]);
});

check('odd changes are refused as a whole', () => {
  const { ask, get } = start(), ok = ['me', NOW, {}];
  for (const bad of [['x', NOW, 1], ['done:', NOW, 1], ['__proto__', NOW, 1], ['me', 'soon', 1], ['me', -1, 1], ['me', NaN, 1], ['me', NOW], ['own:1', NOW, 'x'.repeat(20001)], 'me', null]) assert.strictEqual(ask({ changes: [ok, bad] }).error, 'bad_input');
  assert.strictEqual(ask({ changes: Array(501).fill(ok) }).error, 'bad_input');
  assert.strictEqual(get({}).rows.length, 0);
});

const device = () => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); return { endpoint: 'https://fcm.googleapis.com/fcm/send/' + crypto.randomUUID(), keys: { p256dh: e.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') } }; };
check('reminders go out once, are retried when refused, and stop for a device that is gone', () => {
  const due = new Date(NOW + 3 * 36e5); // 13:00 in Cairo
  const work = [post('w', 'Hw 5', { dueDate: { year: 2026, month: 12, day: 25 }, dueTime: { hours: due.getUTCHours() } })];
  const { gs, get, ask, later } = start([cls('11', 'Science A', { work })]);
  gs.tick(); assert.strictEqual(gs._pushes.length, 0); // no device yet
  const d1 = device(); get({ action: 'notifyOn', sub: d1 }); get({ action: 'notifyOn', sub: d1 });
  gs._codes = [500, 500]; gs.tick(); // refused twice: nothing is marked as sent
  gs.tick(); assert.strictEqual(gs._pushes.length, 3); // the overview, at last
  gs.tick(); assert.strictEqual(gs._pushes.length, 3);
  later(60 * MIN); gs.tick(); later(5 * MIN); gs.tick(); assert.strictEqual(gs._pushes.length, 4); // 2 hours before, once
  gs._codes = [410]; get({ action: 'notifyTest' }); assert.deepStrictEqual(JSON.parse(gs._props.PUSH_SUBS), []);
  assert.strictEqual(ask({ action: 'notifyOn', sub: { ...d1, endpoint: 'https://evil.example/x' } }).error, 'bad_input');
});

check('the alarms in her main calendar follow her homework, and her own events are never touched', () => {
  const at = (h) => ({ dueDate: { year: 2026, month: 12, day: 25 }, dueTime: { hours: h } }), work = [post('a', 'Hw 5', at(16)), post('b', 'Quiz', at(16)), post('c', 'Hw 6', at(20))]; // 18:00 and 22:00 in Cairo
  const { gs, get, later } = start([cls('11', 'Science A', { work })]);
  const hers = [{ id: 'h1', summary: 'Dentist', start: { dateTime: iso(-1) }, end: { dateTime: iso(-2) } }, { id: 'h2', summary: 'Birthday', start: { date: '2026-12-26' }, end: { date: '2026-12-27' } },
    { id: 'h3', summary: 'Hw 6 is due at 10:00 PM', start: { dateTime: iso(-1) }, end: { dateTime: iso(-2) }, extendedProperties: { private: { other: '1' } } }];
  const show = () => gs._events.filter((e) => !hers.includes(e)).map((e) => [e.start.dateTime.slice(11, 16), e.summary]).sort();
  assert.deepStrictEqual(show(), [['14:00', '2 things are due at 6:00 PM'], ['18:00', 'Hw 6 is due at 10:00 PM']]);
  assert.deepStrictEqual(gs._events[0].reminders, { useDefault: false, overrides: [10, 5, 0].map((minutes) => ({ method: 'popup', minutes })) });
  gs._events.push(...hers);
  const calls = gs._calendarCalls; gs.tick(); assert.strictEqual(gs._calendarCalls, calls); // nothing changed: Google isn't asked
  get({ changes: [['done:w:a', NOW, true], ['done:w:c', NOW, true]] }); gs.tick();
  assert.deepStrictEqual(show(), [['14:00', 'Quiz is due at 6:00 PM']]);
  gs.turnOn(); assert.strictEqual(show().length, 1); // a second Turn on adds nothing twice
  later(6 * 36e5 + MIN); gs.tick(); assert.deepStrictEqual(show(), [['14:00', 'Quiz is due at 6:00 PM']]); // sounding now: it stays
  assert.ok(hers.every((e) => gs._events.includes(e)));
});

check('after a day without a sync she is told once', () => {
  const { gs, get, later } = start(); get({ action: 'notifyOn', sub: device() }); gs._fail = () => true;
  later(DAY + 14 * 36e5); gs.tick(); gs.tick(); // midnight: no overview in the way
  assert.strictEqual(gs._pushes.length, 1);
});
const parentOf = (gs) => { gs.newParentLink(); const k = gs._alert.split('#key=')[1]; return (body) => gs.post({ key: k, action: 'sync', ...body }); };
const exam = (more = {}) => ({ c: '11', kind: 'task', type: 'Exam', t: 'Science exam', s: '', at: NOW, due: NOW + DAY, ...more });
check('a parent link opens the same data, says so, and a new one replaces the old', () => {
  const { gs, get, ask } = start(), parent = parentOf(gs);
  get({ changes: [['known:t1', NOW, 2]] });
  const d = parent({}).data;
  assert.deepStrictEqual([d.parent, d.items.length, val(d)], [true, 6, { 'known:t1': 2 }]);
  assert.strictEqual(get({}).parent, undefined);
  const next = parentOf(gs);
  assert.deepStrictEqual([parent({}).error, next({}).ok, ask({}).ok], ['signed_out', true, true]);
  gs.newLink(); assert.ok(next({}).ok); // hers changing leaves theirs alone
  delete gs._props.PARENT_HASH; assert.strictEqual(next({}).error, 'signed_out');
});

check('parents can add, change and remove exams, and nothing else', () => {
  const { gs, get } = start(), parent = parentOf(gs), refused = (changes) => assert.strictEqual(parent({ changes }).error, 'bad_input');
  get({ changes: [['own:hw', NOW, { ...exam(), type: 'Homework' }], ['own:hers', NOW, exam()], ['own:quiz', NOW, exam({ type: 'Quiz', url: 'https://x.example', via: 'link' })]] });
  assert.ok(parent({ changes: [['own:e1', NOW, exam()]] }).ok);
  assert.strictEqual(val(get({}))['own:e1'].t, 'Science exam');
  assert.ok(parent({ changes: [['own:e1', NOW + 1, exam({ due: NOW + 2 * DAY })], ['own:hers', NOW + 1, null]] }).ok);
  const before = JSON.stringify(gs._sheets.State._rows);
  for (const bad of [['done:w:1', NOW, true], ['me', NOW, {}], ['edit:own:e1', NOW, { t: 'x' }], ['own:hw', NOW + 5, null], ['own:quiz', NOW + 5, null], ['own:hw', NOW + 5, exam()], ['own:e2', NOW, { ...exam(), type: 'Homework' }], ['own:e2', NOW, exam({ url: 'https://x.example' })],
    ['own:e2', NOW, exam({ due: null })], ['own:e2', NOW, exam({ due: '5' })], ['own:e2', NOW, exam({ t: 'x'.repeat(201) })], ['own:e2', NOW, exam({ t: { a: 1 } })], ['own:e2', NOW, exam({ s: {} })], ['own:e2', NOW, 5], ['own:e2', NOW, [1]]]) refused([['own:ok', NOW, exam()], bad]);
  assert.strictEqual(JSON.stringify(gs._sheets.State._rows), before); // refused as a whole
});

check('a device gets the reminders of the link it opened last, and only those', () => {
  const { gs, get } = start(), parent = parentOf(gs), d = device(), list = (k) => JSON.parse(gs._props[k] || '[]').length;
  get({ action: 'notifyOn', sub: d }); assert.deepStrictEqual([list('PUSH_SUBS'), list('PUSH_PARENTS')], [1, 0]);
  assert.ok(parent({ action: 'notifyOn', sub: d }).ok); assert.deepStrictEqual([list('PUSH_SUBS'), list('PUSH_PARENTS')], [0, 1]);
  assert.ok(parent({ action: 'notifyOn', sub: device() }).ok); get({ action: 'notifyOn', sub: device() });
  parent({ action: 'notifyTest' }); assert.strictEqual(gs._pushes.length, 2);
  parent({ action: 'notifyOff', endpoint: d.endpoint }); assert.deepStrictEqual([list('PUSH_SUBS'), list('PUSH_PARENTS')], [1, 1]);
  gs.newParentLink(); assert.deepStrictEqual([list('PUSH_SUBS'), list('PUSH_PARENTS')], [1, 0]); // whoever had the old link hears nothing more
});
check('parents get their own messages, once, and hers stay hers', () => {
  const work = [post('w', 'Hw 5', { dueDate: { year: 2026, month: 12, day: 26 }, dueTime: { hours: 16 } })]; // tomorrow, 18:00 in Cairo
  const { gs, get, later } = start([cls('11', 'Science A', { work })]), parent = parentOf(gs), calls = gs._calendarCalls;
  assert.ok(parent({ action: 'notifyOn', sub: device() }).ok);
  gs.tick(); assert.strictEqual(gs._pushes.length, 0); // 10 AM is her message, and no device of hers is on
  later(8 * 36e5); gs._codes = [500, 500]; gs.tick(); // 6 PM, refused twice
  gs.tick(); later(5 * MIN); gs.tick(); assert.strictEqual(gs._pushes.length, 3); // sent on the next try, then never again
  later(22 * 36e5); gs.tick(); later(5 * MIN); gs.tick(); assert.strictEqual(gs._pushes.length, 4); // 2 hours before
  assert.deepStrictEqual(Object.keys(JSON.parse(gs._props.PARENTS_RUNG)).length, 2);
  later(3 * 36e5); get({ changes: [['own:2', gs._now, exam({ due: gs._now + 36e5 })]] }); gs.tick();
  assert.deepStrictEqual([gs._pushes.length, Object.keys(JSON.parse(gs._props.PARENTS_RUNG)).length], [5, 1]); // what is over is forgotten
});
console.log(n + ' server checks passed');
