const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { local } = require('./cairo');
const ctx = vm.createContext({}); vm.runInContext(fs.readFileSync(path.join(__dirname, '../core.js'), 'utf8'), ctx);
const plain = (x) => JSON.parse(JSON.stringify(x));
let n = 0; const check = (name, fn) => { fn(); n++; console.log('  ✓ ' + name); };

const at = (d, h = 9) => new Date(Date.UTC(2026, 11, d, h)).toISOString();
const pdf = (id, title) => ({ driveFile: { driveFile: { id, title, alternateLink: `https://drive.google.com/file/d/${id}/view` } } });
const link = (url, title = '') => ({ link: { url, title } });
const post = (id, title, more = {}) => ({ id, title, creationTime: at(5), alternateLink: 'https://classroom.google.com/c/1/m/' + id, creatorUserId: 'T1', ...more });
const COURSE = { id: 'c1', name: 'Combined science group 7', creationTime: at(1) };
const topics = [{ topicId: 'b', name: 'Biology notes' }, { topicId: 'c', name: 'Chemistry recordings' }, { topicId: 'h', name: 'Homework' }];
const sort = (raw, course = COURSE) => plain(ctx.sortCourse(course, { topics, ...raw }, local));
const one = (raw, course) => sort(raw, course).items[0];
const kinds = (raw) => sort(raw).items.map((i) => i.kind);

check('each kind of post goes to its section, first rule first', () => {
  assert.deepStrictEqual(kinds({ work: [post('1', 'Past paper homework', { materials: [pdf('x', 'a.pdf')] })] }), ['task']);
  assert.deepStrictEqual(kinds({ materials: [post('1', 'Forces', { materials: [pdf('x', 'Forces.mp4')] })] }), ['rec']);
  assert.deepStrictEqual(kinds({ materials: [post('1', 'Mock video', { materials: [pdf('x', 'Mock.MP4')] })] }), ['rec']);
  assert.deepStrictEqual(kinds({ materials: [post('1', 'Cells', { materials: [pdf('x', 'Cells past paper.pdf')] })] }), ['q']);
  assert.deepStrictEqual(kinds({ materials: [post('1', 'Cells_MS', { materials: [pdf('x', 'scan.pdf')] })] }), ['q']);
  assert.deepStrictEqual(kinds({ materials: [post('1', 'Cells', { materials: [pdf('x', 'Cells.pdf')] })] }), ['note']);
  assert.deepStrictEqual(kinds({ materials: [post('1', 'Forms and systems', { materials: [pdf('x', 'Systems.pdf')] })] }), ['note']); // "ms" inside a word
  assert.deepStrictEqual(kinds({ materials: [post('1', 'Class 4', { topicId: 'c' })] }), ['rec']);
  assert.deepStrictEqual(kinds({ materials: [post('1', 'No lesson today')] }), ['news']);
  assert.deepStrictEqual(kinds({ materials: [post('1', '')] }), []);
  assert.deepStrictEqual(kinds({ announcements: [{ id: '9', text: 'Bring a ruler\nThanks', creationTime: at(5) }] }), ['news']);
});

check('one post fills several places, each with its own link', () => {
  const { items } = sort({ materials: [post('1', 'Energy', { materials: [pdf('v', 'Energy.mp4'), pdf('p1', 'IMG_201.pdf'), pdf('p2', 'Energy summary.pdf')] })] });
  assert.deepStrictEqual(items.map((i) => [i.id, i.kind, i.t]), [['m:1:v', 'rec', 'Energy'], ['m:1:p1', 'note', 'Energy, part 1'], ['m:1:p2', 'note', 'Energy summary']]);
  assert.strictEqual(items[2].url, 'https://drive.google.com/file/d/p2/view');
  assert.strictEqual(items[2].dl, 'https://drive.google.com/uc?export=download&id=p2');
  assert.strictEqual(items[1].file, 'IMG_201.pdf'); // what the download is called
});

check('Zoom links in the text: recordings, live classes, and the passcode kept beside them', () => {
  const rec = one({ materials: [post('1', 'Class 5', { topicId: 'c', description: 'Watch: https://us02web.zoom.us/rec/share/abc?x=1.\nPasscode: test' })] });
  assert.deepStrictEqual([rec.kind, rec.via, rec.url], ['rec', 'zoom', 'https://us02web.zoom.us/rec/share/abc?x=1']);
  assert.match(rec.text, /Passcode/);
  const live = one({ materials: [post('1', 'Join', { description: 'https://us02web.zoom.us/j/123' })] });
  assert.deepStrictEqual([live.kind, live.via], ['news', 'live']);
  assert.strictEqual(one({ materials: [post('1', 'Watch', { materials: [{ youtubeVideo: { id: 'yy', title: 'V' } }] })] }).via, 'youtube');
});

check('a link that is not a web address never gets through', () => {
  const i = one({ work: [post('1', 'Hw', { materials: [link('javascript:alert(1)', 'x'), link('https://ok.example/a', 'Sheet')] })] });
  assert.deepStrictEqual(i.files.map((f) => f.url), ['https://ok.example/a']);
  const long = (x) => one({ materials: [post('1', 'Paper', { materials: [link('https://ok.example/' + 'a'.repeat(900) + x)] })] }).id;
  assert.ok(long('1').length < 40); assert.notStrictEqual(long('1'), long('2')); assert.strictEqual(long('1'), long('1'));
  for (const bad of ['data:text/html,x', ' javascript:x', 'https://a"onclick=', '', null]) assert.strictEqual(ctx.safeUrl(bad), '');
});

check('subject: topic, then title, then file, then teacher, then General', () => {
  const m = (id, title, more) => post(id, title, { materials: [pdf('f' + id, 'a.pdf')], ...more });
  const raw = { materials: [m('1', 'Physics help', { topicId: 'b' }), m('2', 'chem class 3'), { ...m('3', 'Lesson'), materials: [pdf('q', 'Physics_1.pdf')] },
    m('4', 'phy 1', { creatorUserId: 'P' }), m('5', 'phy 2', { creatorUserId: 'P' }), m('6', 'phy 3', { creatorUserId: 'P' }), m('7', 'Waves', { creatorUserId: 'P' }), m('8', 'Hello', { creatorUserId: 'Z' })] };
  const by = Object.fromEntries(sort(raw).items.map((i) => [i.id.split(':')[1], i.s]));
  assert.deepStrictEqual(by, { 1: 'Biology', 2: 'Chemistry', 3: 'Physics', 4: 'Physics', 5: 'Physics', 6: 'Physics', 7: 'Physics', 8: 'General' });
  assert.deepStrictEqual(sort(raw).course.subjects, ['Biology', 'Chemistry', 'Physics']);
});

check('a class with one subject has no General, and other courses work too', () => {
  const raw = { materials: [post('1', 'Hello', { materials: [pdf('x', 'a.pdf')] })] };
  assert.deepStrictEqual([one(raw, { ...COURSE, name: 'A-level Biology 2' }).s, sort(raw, { ...COURSE, name: 'A-level Biology 2' }).course.level], ['Biology', 'A-level']);
  assert.deepStrictEqual([one(raw, { ...COURSE, name: 'ESL group B' }).s, sort(raw, { ...COURSE, name: 'ESL group B' }).course.level], ['English', 'IGCSE']);
  assert.strictEqual(one(raw, { ...COURSE, name: 'Art' }).s, '');
  assert.deepStrictEqual(['English as a Second Language', 'AS Biology', 'Chem A level'].map((x) => ctx.levelOf(x)), ['IGCSE', 'A-level', 'A-level']);
});

check('due dates: UTC times, whole hours, and no time means the end of the day in Cairo', () => {
  const due = (dueDate, dueTime) => ctx.dueOf({ dueDate, dueTime }, local);
  assert.strictEqual(due({ year: 2026, month: 12, day: 26 }, { hours: 21, minutes: 59 }), Date.UTC(2026, 11, 26, 21, 59));
  assert.strictEqual(due({ year: 2026, month: 12, day: 26 }, { hours: 9 }), Date.UTC(2026, 11, 26, 9));
  assert.strictEqual(due({ year: 2026, month: 12, day: 26 }), Date.UTC(2026, 11, 26, 21, 59)); // winter, UTC+2
  assert.strictEqual(due({ year: 2026, month: 7, day: 26 }), Date.UTC(2026, 6, 26, 20, 59)); // summer, UTC+3
  assert.strictEqual(due(undefined), null);
});

check('homework: kind, answers, and handed in', () => {
  const { items } = sort({ work: [post('1', 'Bio CW 4', { materials: [pdf('a', 'CW4.pdf'), pdf('b', 'CW4 Ms.pdf')] }), post('2', 'Quiz 1'), post('3', 'Hw 5', { topicId: 'h' })],
    submissions: [{ courseWorkId: '1', state: 'TURNED_IN' }, { courseWorkId: '2', state: 'CREATED' }, { courseWorkId: '3', state: 'RETURNED' }] });
  assert.deepStrictEqual(items.map((i) => [i.type, i.done]), [['Classwork', true], ['Quiz', false], ['Homework', true]]);
  assert.deepStrictEqual(items[0].files.map((f) => f.a), [false, true]);
});

check('posted twice: once on screen, keeping the date and both ids', () => {
  const file = { materials: [pdf('same', 'cw3.pdf')] };
  const { items } = sort({ work: [post('1', 'chem classwork 3', file), post('2', 'Chem classwork 3', { ...file, creationTime: at(5, 12), dueDate: { year: 2026, month: 12, day: 9 } })], submissions: [{ courseWorkId: '1', state: 'TURNED_IN' }] });
  assert.deepStrictEqual(items.map((i) => [i.id, i.also, i.done]), [['w:2', ['w:1'], true]]);
  assert.strictEqual(sort({ work: [post('1', 'Hw', file), post('2', 'Hw', { ...file, creationTime: at(8) })] }).items.length, 2); // days apart: two
  assert.strictEqual(sort({ work: [post('1', 'Hw 1'), post('2', 'Hw 2')] }).items.length, 2);
});

check('the same note or recording posted twice in a day is one; another file, or days later, is not', () => {
  const notes = (id, key, day) => post(id, 'Physics handwritten notes', { materials: [pdf(key, 'notes.pdf')], ...(day ? { creationTime: at(day) } : {}) });
  assert.deepStrictEqual(sort({ materials: [notes('1', 'a'), notes('2', 'a')] }).items.map((i) => i.also?.length), [1]);
  assert.strictEqual(sort({ materials: [notes('1', 'a'), notes('2', 'b')] }).items.length, 2);
  assert.strictEqual(sort({ materials: [notes('1', 'a'), notes('2', 'a', 9)] }).items.length, 2);
});

check('newest wins, and a tie is settled the same way everywhere', () => {
  assert.ok(ctx.isNewer(2, 'a', 1, 'b')); assert.ok(!ctx.isNewer(1, 'z', 2, 'a')); assert.ok(ctx.isNewer(1, 'b', 1, 'a')); assert.ok(!ctx.isNewer(1, 'a', 1, 'a'));
  assert.ok(ctx.isOld(1, 91 * 864e5)); assert.ok(!ctx.isOld(1, 89 * 864e5)); assert.ok(!ctx.isOld(0, 91 * 864e5)); // nothing posted yet
  assert.ok(ctx.safeEqual('abc', 'abc')); for (const [a, b] of [['abc', 'abd'], ['abc', 'ab'], ['', 'a'], ['aa', 'a'], ['a', '']]) assert.ok(!ctx.safeEqual(a, b));
});
check('a test is told apart from homework about one', () => {
  const type = (t) => one({ work: [post('1', t)] }).type;
  assert.deepStrictEqual(['Mock exam 1', 'Chemistry test 2', 'Unit test', 'December mock', 'Final exams'].map(type), Array(5).fill('Exam'));
  assert.deepStrictEqual(['Past exam questions', 'Hw 5 before the exam', 'Tests for ions', 'Exam revision', 'Mock paper', 'Test tube reactions', 'Latest work'].map(type), Array(7).fill('Homework'));
  assert.deepStrictEqual(['Quiz 1', 'Physics CW 3 (mock)'].map(type), ['Quiz', 'Classwork']);
});

check('returned by the teacher is not the same as handed in', () => {
  const s = (state) => { const i = one({ work: [post('1', 'Hw')], submissions: [{ courseWorkId: '1', state }] }); return [i.done, i.back]; };
  assert.deepStrictEqual(['TURNED_IN', 'RETURNED', 'CREATED', 'RECLAIMED_BY_STUDENT'].map(s), [[true, undefined], [true, true], [false, undefined], [false, undefined]]);
  const twice = (a, b) => { const i = one({ work: [post('1', 'Hw'), post('2', 'Hw')], submissions: [{ courseWorkId: '1', state: a }, { courseWorkId: '2', state: b }] }); return [i.done, i.back]; };
  assert.deepStrictEqual([twice('CREATED', 'RETURNED'), twice('RETURNED', 'TURNED_IN'), twice('TURNED_IN', 'RETURNED')], [[true, true], [true, undefined], [true, undefined]]);
});
console.log(n + ' sorting checks passed');
