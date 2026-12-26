import assert from 'node:assert'
import { cheer, praise } from './cheer.ts'
import { followed, isLate, standing, studied, unsettled, whenOf, join, topicsOf, tidy, passcode, webLink, dueAt, dayOf, iso, fromIso, videoSearch, ratedAs, type Course, type Item, type State } from './model.ts'

let n = 0; const check = (name: string, fn: () => void) => { fn(); n++; console.log('  ✓ ' + name) }
const T0 = Date.UTC(2026, 11, 10, 9), DAY = 864e5
const sci: Course = { id: 'c1', name: 'Combined Science', level: 'IGCSE', subjects: ['Biology', 'Chemistry', 'Physics'], at: T0, old: false }
const it = (id: string, kind: Item['kind'], t: string, s = 'Biology', day = 0, more: Partial<Item> = {}): Item => ({ id, c: 'c1', kind, t, s, at: T0 + day * DAY, ...more })
const one = (items: Item[], state: State = {}, course = sci) => join(items, [course], state)[0]
const names = (items: Item[], state: State = {}, course = sci) => topicsOf(one(items, state, course), state).topics.map((t) => t.t)

check('her names, places and ticks go over the teacher’s; hidden items leave and can come back', () => {
  const items = [it('m:1:a', 'note', 'Cells'), it('w:1', 'task', 'Hw', 'General', 1, { done: true }), it('m:2:b', 'note', 'Junk')]
  const c = one(items, { 'edit:m:1:a': { t: 'Cell biology', kind: 'q', s: 'Chemistry' }, 'done:w:1': false, 'edit:m:2:b': { hide: true }, 'course:c1': { name: 'Science' } })
  assert.deepStrictEqual(c.items.map((i) => [i.t, i.kind, i.s, i.done]), [['Hw', 'task', 'General', false], ['Cell biology', 'q', 'Chemistry', false]])
  assert.deepStrictEqual([c.name, c.hidden.map((i) => i.id)], ['Science', ['m:2:b']])
  assert.strictEqual(one(items, { 'edit:m:2:b': null }).items.length, 3)
})

check('her date stands until the teacher changes theirs, and then she is told', () => {
  const at = (due: number | null, state: State) => { const i = one([it('w:1', 'task', 'Hw', 'General', 0, { due })], state).items[0]; return [i.due, i.moved] }
  const hers = { 'date:w:1': { due: 500, was: 100 } }
  assert.deepStrictEqual([at(100, hers), at(200, hers), at(100, {}), at(null, { 'date:w:1': { due: 500, was: null } }), at(100, { 'date:w:1': { due: null, was: 100 } })], [[500, false], [200, true], [100, false], [500, false], [null, false]])
})

check('homework posted twice keeps the tick from either post; her own homework joins in', () => {
  const twice = it('w:2', 'task', 'Hw', 'General', 0, { also: ['w:1'] })
  assert.strictEqual(one([twice], { 'done:w:1': true }).items[0].done, true)
  assert.strictEqual(one([twice], { 'done:w:1': true, 'done:w:2': false }).items[0].done, false)
  const c = one([], { 'own:x': { c: 'c1', kind: 'task', t: 'From WhatsApp', s: 'General', at: T0, due: 5 }, 'own:y': null, 'own:z': { c: 'gone', kind: 'task', t: '?', s: '', at: 1 } })
  assert.deepStrictEqual(c.items.map((i) => [i.id, i.own, i.t]), [['own:x', true, 'From WhatsApp']])
})

check('titles are tidied into topics, and parts of one topic join', () => {
  for (const [a, b] of [['Energy, part 1 (handwritten)', 'Energy'], ['Pressure 18/12/2026', 'Pressure'], ['Cells_and_tissues 4 Dec', 'Cells and tissues'], ['Part 2', 'Part 2'], ['Reactions - pt. 3', 'Reactions'], ['(handwritten)', '(handwritten)'], ['Marching rates', 'Marching rates']]) assert.strictEqual(tidy(a), b)
  const items = [it('m:1:a', 'note', 'Energy, part 1', 'Physics', 0), it('m:1:b', 'note', 'Energy, part 2 (handwritten)', 'Physics', 0), it('m:3:c', 'note', 'Energy', 'Biology', 1)]
  const { topics } = topicsOf(one(items), {})
  assert.deepStrictEqual(topics.map((t) => [t.t, t.s, t.notes.length]), [['Energy', 'Physics', 2], ['Energy', 'Biology', 1]])
  assert.strictEqual(topicsOf(one(items), { 'known:m:1:b': 3 }).topics[0].known, 3) // rated on either note
  assert.deepStrictEqual(ratedAs(one(items).items.find((i) => i.id === 'm:1:b')!, topics), ['m:1:a', 'm:1:b'])
})

check('rename, join, split, remove and bring back', () => {
  const items = [it('a', 'note', 'Cells'), it('b', 'note', 'Cells part 2', 'Biology', 1), it('c', 'note', 'Enzymes', 'Biology', 2)]
  assert.deepStrictEqual(names(items, { 'topic:c1:a': { t: 'Cell biology' } }), ['Cell biology', 'Enzymes'])
  assert.deepStrictEqual(names(items, { 'topic:c1:c': { into: 'a' } }), ['Cells'])
  assert.deepStrictEqual(names(items, { 'topic:c1:a': { alone: true }, 'topic:c1:b': { alone: true } }), ['Cells', 'Cells', 'Enzymes'])
  assert.deepStrictEqual(names(items, { 'topic:c1:a': { into: 'c' }, 'topic:c1:c': { into: 'a' } }).length >= 1, true) // two devices joined them the other way round: no endless loop
  const r = topicsOf(one(items, {}), { 'topic:c1:c': { off: true } })
  assert.deepStrictEqual([r.topics.map((t) => t.t), r.removed.map((t) => t.t)], [['Cells'], ['Enzymes']])
})

check('topics come from the place she picks, and changing it back loses nothing', () => {
  const items = [it('n', 'note', 'Useful phrases', 'English'), it('w:1', 'task', 'Summary practice', 'English', 1), it('q', 'q', 'Email practice', 'English', 2)]
  const eng: Course = { ...sci, name: 'English', subjects: ['English'] }, own = { 'topic:c1:u1': { own: true, name: 'Summary writing', s: 'English', at: T0 - 1 } }
  assert.deepStrictEqual([one(items, {}, eng).source, one(items, {}, eng).parts, one(items, {}, eng).sets], ['work', ['q', 'p'], 3])
  assert.deepStrictEqual(names(items, own, eng), ['Summary writing', 'Summary practice', 'Email practice'])
  assert.deepStrictEqual(names(items, { ...own, 'course:c1': { source: 'own' } }, eng), ['Summary writing'])
  assert.deepStrictEqual(names(items, { ...own, 'course:c1': { source: 'notes' } }, eng), ['Summary writing', 'Useful phrases'])
  assert.deepStrictEqual([one([it('n', 'note', 'Cells'), it('r', 'rec', 'Cells')]).parts, one([]).source], [['v', 'n', 'q', 'r', 'p'], 'own'])
})

check('recordings and questions join their topic by title, then by date, and otherwise stay loose', () => {
  const items = [it('n1', 'note', 'Pressure', 'Physics', 0), it('n2', 'note', 'Animal nutrition', 'Biology', 0), it('n3', 'note', 'Plant nutrition', 'Biology', 6),
    it('r1', 'rec', 'Session 5: Pressure', 'Physics', 9), it('r2', 'rec', 'Bio class', 'Biology', 5), it('r3', 'rec', 'Bio class 9', 'Biology', 20), it('r4', 'rec', 'Generating electricity', 'Physics', 0), it('q1', 'q', 'Animal nutrition classified', 'Biology', 30), it('q2', 'q', 'Past papers', 'Biology', 0)]
  const at = (state: State = {}) => { const r = topicsOf(one(items, state), state); return [Object.fromEntries(r.topics.map((t) => [t.t, [...t.recs, ...t.sets].map((i) => i.id)])), r.loose.map((i) => i.id).sort()] }
  assert.deepStrictEqual(at(), [{ 'Generating electricity': ['r4'], Pressure: ['r1'], 'Animal nutrition': ['q1'], 'Plant nutrition': ['r2'] }, ['q2', 'r3']])
  assert.deepStrictEqual(at({ 'edit:r4': { topic: 'n1' }, 'edit:r2': { topic: '' } }), [{ Pressure: ['r4', 'r1'], 'Animal nutrition': ['q1'], 'Plant nutrition': [] }, ['q2', 'r2', 'r3']])
})

check('a lesson without notes is a topic, named by the line under it or its file when the title says nothing', () => {
  const items = [it('m:1', 'rec', '21/11 Chemistry class 2', 'Chemistry', 0, { text: 'Bonding\n\nhttps://z.co/r\n\nPasscode: x' }), it('m:2', 'rec', '5/12 Chemistry class 4', 'Chemistry', 1, { text: 'Separation techniques' }), it('m:3', 'rec', 'Chemistry office hours 2', 'Chemistry', 2, { text: 'Bonding + Separation techniques' }),
    it('m:4', 'rec', '12/12 Chemistry class 5', 'Chemistry', 30, { text: 'Solving' }), it('m:5:v', 'rec', '5/11 physics recording', 'Physics', 0, { file: 'CS - Live Session 4   5 Dec Ch. 3 Forces.mp4' }),
    it('m:6:v', 'rec', '28/11 physics recording+ handwritten notes', 'Physics', 1, { file: 'Live Session 3 28 Nov Ch. 2 Motion graphs.mp4' }), it('m:6:n', 'note', '28/11 physics recording+ handwritten notes', 'Physics', 1, { file: '28th November physics handwritten notes.pdf' }),
    it('m:7:n', 'note', '20/11 physics handwritten notes', 'Physics', 20), it('m:8:n', 'note', '27/11 physics handwritten notes', 'Physics', 30), it('m:9:n', 'note', 'Biology course plan'), it('m:10:n', 'note', 'June 2027 Cs 3', 'Biology', 40), it('m:11', 'rec', '27/11 Bio class recoding', 'Biology', 40)]
  const r = topicsOf(one(items), {})
  assert.deepStrictEqual(r.topics.map((t) => [t.t, t.notes.length, t.recs.map((i) => i.id)]), [['Bonding', 0, ['m:1']], ['Ch. 3 Forces', 0, ['m:5:v']], ['Separation techniques', 0, ['m:2', 'm:3']], ['Ch. 2 Motion graphs', 1, ['m:6:v']], ['20/11 physics handwritten notes', 1, []], ['27/11 physics handwritten notes', 1, []], ['June 2027 Cs 3', 1, ['m:11']]])
  assert.deepStrictEqual(r.loose.map((i) => i.id).sort(), ['m:4', 'm:9:n'])
  assert.deepStrictEqual(topicsOf(one(items), { 'topic:c1:m:1': { off: true } }).removed.map((t) => t.t), ['Bonding'])
})

check('missed: a lesson not watched, or notes not known', () => {
  const items = [it('n', 'note', 'Cells'), it('r', 'rec', 'Cells')], miss = (s: State) => topicsOf(one(items, s), s).topics[0].miss
  assert.deepStrictEqual([miss({}), miss({ 'known:n': 3 }), miss({ 'known:n': 3, 'done:r': true }), miss({ 'known:n': 1, 'done:r': true })], [true, true, false, true])
})

check('passcodes, links, dates and search words', () => {
  assert.deepStrictEqual(['Passcode: aB3!x', 'pass code is 99', 'Password:q7#', 'no code here'].map(passcode), ['aB3!x', '99', 'q7#', ''])
  assert.deepStrictEqual(['https://a.co/x', ' http://a.co ', 'javascript:alert(1)', 'a.co', 'https://a b.co', 'https://a.co/"x'].map(webLink), ['https://a.co/x', 'http://a.co', '', '', '', ''])
  assert.strictEqual(iso(dayOf(dueAt('2026-12-26', '23:59'))), '2026-12-26'); assert.strictEqual(iso(fromIso('2027-02-28') + 1), '2027-03-01')
  const c = one([], { 'course:c1': { chans: [{ t: 'Mine', url: 'https://www.youtube.com/@abc' }, { t: 'Site', url: 'https://x.co/v' }] } }), f = videoSearch(c, 'Physics', 'Energy, part 1 (handwritten)')
  assert.strictEqual(f.words, 'Energy IGCSE Physics explained'); assert.deepStrictEqual(f.channels.map((x) => x.t), ['Cognito', 'Physics Online', 'Science Shorts', 'Mine', 'Site'])
  assert.strictEqual(f.channels[3].url, 'https://www.youtube.com/@abc/search?query=Energy')
  assert.strictEqual(videoSearch({ ...c, subjects: ['English'] }, '', 'Emails').words, 'Emails IGCSE English explained')
})
check('cheers name the person only when there is one', () => {
  const all = Array.from({ length: 40 }, (_, i) => [cheer(i), praise(i), cheer(i, 'Kim'), praise(i, 'Kim')])
  assert.ok(all.flat().every((x) => x && !x.includes('{'))); assert.ok(all.some((x) => x[2].includes('Kim')) && !all.some((x) => x[0].includes('Kim')))
})
const day = dayOf(T0), local = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime() // this device's clock, as in the app
const exam = (due: number, more = {}) => ({ c: 'c1', kind: 'task', type: 'Exam', t: 'Science exam', s: 'General', at: T0, due, ...more })

check('an exam says when it is, without a time nobody gave, and is never late', () => {
  const [at, no, quiz, hw] = one([it('w:1', 'task', 'Quiz 1', 'General', 0, { type: 'Quiz', due: local(11, 23, 59) }), it('w:2', 'task', 'Hw', 'General', 0, { due: local(11, 23, 59) })], { 'own:1': exam(local(11, 10)), 'own:2': exam(local(11, 23, 59)) }).items.sort((a, b) => a.id.localeCompare(b.id))
  assert.deepStrictEqual([at, no, quiz, hw].map((i) => whenOf(i, day)), ['Tomorrow at 10:00 AM', 'Tomorrow', 'Tomorrow at 11:59 PM', 'Tomorrow at 11:59 PM'])
  assert.deepStrictEqual([at, no, quiz, hw].map((i) => isLate(i, local(12, 9))), [false, false, true, true])
})

check('parents see what Classroom says, whatever she hid, moved or ticked', () => {
  const items = [it('w:1', 'task', 'Hw 1', 'General', 0, { due: 100, done: true }), it('w:2', 'task', 'Hw 2', 'General', 0, { due: 200 }), it('w:3', 'task', 'Hw 3', 'General', 0, { due: 300 }), it('w:4', 'task', 'Quiz 1', 'General', 0, { due: 400, done: true, back: true, type: 'Quiz' }), it('w:5', 'task', 'Hw 5', 'General', 0), it('m:1:a', 'note', 'Cells')]
  const state: State = { 'done:w:1': false, 'done:w:2': true, 'edit:w:3': { hide: true, kind: 'q', t: 'Sheet 3' }, 'date:w:3': { due: 999, was: 300 }, 'date:w:5': { due: 500, was: null }, 'own:1': exam(600), 'own:2': exam(700, { type: 'Homework', t: 'Essay' }), 'done:own:2': true, 'date:own:1': { due: 650, was: 600 }, 'own:3': null }
  const f = followed(items, join(items, [sci], state), state)
  assert.deepStrictEqual(f.map((x) => [x.t, x.due, standing(x), unsettled(x)]), [['Hw 1', 100, 'Handed in', false], ['Hw 2', 200, 'She says done', true], ['Sheet 3', 300, 'Not handed in', true], ['Quiz 1', 400, 'Returned by teacher', false], ['Hw 5', 500, 'Not handed in', true], ['Science exam', 650, 'Not done', true], ['Essay', 700, 'She says done', false]])
  assert.deepStrictEqual(f.map((x) => [x.exam, x.sitting]).slice(3, 7), [[true, false], [false, false], [true, true], [false, false]])
  assert.strictEqual(followed(items, join(items, [sci], { 'course:c1': { old: true } }), {}).length, 0)
})

check('studying: her plan and new lessons over the last 7 days', () => {
  const items = [it('m:1:a', 'note', 'Cells', 'Biology', -1), it('m:2:b', 'note', 'Enzymes', 'Biology', -2), it('m:3:c', 'rec', 'Osmosis lesson', 'Biology', -3), it('m:4:d', 'rec', 'Bonding lesson', 'Chemistry', -3), it('m:5:e', 'note', 'Too old', 'Biology', -7), it('m:6:f', 'rec', 'Class 6', 'Chemistry', -1, { via: 'none' }), it('m:7:g', 'q', 'Past paper', 'Biology', -1)]
  const card = (id: string, d: number, steps: string[]) => ({ id, d, n: 0, kind: 'study', c: 'c1', key: id, t: id, m: 10, steps: steps.map((x) => [x, x, 5]) })
  const state: State = { 'known:m:1:a': 1, 'done:m:3:c': true, 'own:v': { c: 'c1', kind: 'rec', t: 'Hers', s: 'Biology', at: T0 }, plan: { id: 'p', setup: {} }, 'card:p:a': card('a', day - 1, ['v0', 'n']), 'card:p:b': card('b', day, ['n', 'q0']), 'card:p:c': card('c', day - 7, ['n']), 'card:p:d': card('d', day + 1, ['n']), 'step:a:v0': true, 'step:a:n': true, 'step:b:n': true }
  const s = studied(join(items, [sci], state), state, day)
  assert.deepStrictEqual(s.lessons.map((l) => [l.item.t, l.ok]), [['Cells', true], ['Enzymes', false], ['Osmosis lesson', true], ['Bonding lesson', false]])
  assert.deepStrictEqual(s.plan, { done: 3, all: 4, today: { done: 1, all: 2 }, starts: null })
  assert.strictEqual(studied(join(items, [sci], {}), {}, day).plan, null)
  assert.deepStrictEqual(studied([], { plan: { id: 'p' }, 'card:p:d': card('d', day + 3, ['n']) }, day).plan, { done: 0, all: 0, today: { done: 0, all: 0 }, starts: day + 3 })
})
console.log(n + ' app data checks passed')
