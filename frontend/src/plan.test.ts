import assert from 'node:assert'
import { makePlan, leastHours, addTopics, stepsOf, PAPERS, type Card, type PlanTopic, type Setup, type PlanCourse } from './plan.ts'
import { fromIso, type Hard, type Part } from './model.ts'

let n = 0; const check = (name: string, fn: () => void) => { fn(); n++; console.log('  ✓ ' + name) }
// A finished year: three sciences in one course, an A-level course and English. All invented.
const make = (c: string, s: string, list: string): PlanTopic[] => list.split(' ').map((x, i) => ({ key: `${c}${s}${i}`, c, s, t: `${s} ${i}`, hard: Number(x[0]) as Hard, videos: Number(x[1]), notes: Number(x[2]), miss: i % 6 === 4 }))
const topics = [...make('sci', 'Bio', '111 211 212 211 211 221 322 211 211 322 222 322'), ...make('sci', 'Chem', '111 222 322 321 322 221 111 322'), ...make('sci', 'Phys', '333 221 222 333 211 111'), ...make('al', 'Bio', '222 211 111 322 322 211'), ...make('en', 'English', '200 300 200 200')]
const START = fromIso('2027-03-01'), course = (id: string, exam: string, parts: string, sets = 1): PlanCourse => ({ id, exam: fromIso(exam), parts: [...parts] as Part[], sets })
const base: Setup = { start: START, courses: [course('sci', '2027-05-06', 'vnqrp'), course('al', '2027-05-18', 'vnqrp'), course('en', '2027-05-12', 'qp', 3)], order: 'hard', mix: 'two', rest: [5], hours: 4 }

/** Everything a plan promises, for any choices. `ticked` steps must not come back. */
function sound(s: Setup, cards: Card[], ticked = new Set<string>(), kept: Card[] = [], list = topics) {
  const why = JSON.stringify([s.order, s.mix, s.hours, s.rest, s.courses.map((c) => c.id + c.parts.join('') + c.sets)]), day = new Map<number, Card[]>()
  cards.forEach((x) => day.set(x.d, [...(day.get(x.d) ?? []), x]))
  const seen = new Map<string, number>(), examOf = (c: string) => s.courses.find((x) => x.id === c)!.exam, keptMin = (d: number) => kept.filter((k) => k.d === d).reduce((a, k) => a + k.m, 0)
  for (const [d, x] of day) {
    assert.ok(d >= s.start && !s.rest.includes(new Date(d * 864e5).getUTCDay()), 'a day off or before the start ' + why)
    assert.ok(x.reduce((a, y) => a + y.m, 0) + keptMin(d) <= Math.max(s.hours * 60, keptMin(d)), 'too long a day ' + why)
    assert.ok(x.filter((y) => y.kind === 'paper').length < 2, 'two papers in a day ' + why)
    assert.strictEqual(new Set(x.filter((y) => y.kind === 'study').map((y) => y.key)).size, x.filter((y) => y.kind === 'study').length, 'one topic on two cards ' + why)
  }
  for (const x of cards) {
    assert.ok(x.d < examOf(x.c), 'after the exam ' + why)
    if (x.kind === 'study') assert.ok(examOf(x.c) - x.d > PAPERS, 'a new topic in the last 2 weeks ' + why)
    for (const [id, , m] of x.steps) { const k = x.key + ' ' + id; assert.ok(!seen.has(k) && !ticked.has(k) && m >= 5, 'a step twice, or one already done ' + k + why); seen.set(k, x.d) }
  }
  if (!kept.length && !ticked.size) for (const c of s.courses) assert.strictEqual(cards.some((x) => x.c === c.id && x.kind === 'paper'), c.parts.includes('p'), 'papers for a course that asked for them, and only then ' + why)
  assert.strictEqual(new Set(cards.map((x) => x.id)).size, cards.length, 'two cards with one id ' + why)
  const placed = new Set(kept.flatMap((k) => k.steps.map((y) => k.key + ' ' + y[0])))
  for (const c of s.courses) for (const t of list.filter((t) => t.c === c.id)) {
    const steps = stepsOf(t, c).map((y) => t.key + ' ' + y[0]).filter((k) => !ticked.has(k) && !placed.has(k)), days = steps.map((k) => seen.get(k))
    assert.ok(days.every((d) => d !== undefined), 'a step is missing ' + why)
    assert.deepStrictEqual(days, days.toSorted((a, b) => a! - b!), 'practice before the video ' + why)
    const r = seen.get(t.key + ' r')
    if (c.parts.includes('r') && stepsOf(t, c).length && !ticked.has(t.key + ' r')) { assert.ok(r !== undefined, 'no review ' + why); if (days.length) assert.ok(r! - days.at(-1)! >= 4, 'a review too soon ' + why) }
  }
}

check('every mix of choices keeps every promise, and a refusal is never wrong', () => {
  let made = 0, refused = 0
  for (const order of ['hard', 'weak', 'book'] as const) for (const mix of ['two', 'block', 'one'] as const) for (const rest of [[5], [], [5, 6]]) for (const hours of [2, 3, 4, 5, 6])
    for (const on of [['sci'], ['en'], ['sci', 'en'], ['al', 'en'], ['sci', 'al', 'en']]) for (const parts of ['vnqrp', 'vnq', 'qp', 'p']) {
      const s: Setup = { ...base, order, mix, rest, hours, courses: base.courses.filter((c) => on.includes(c.id)).map((c) => ({ ...c, parts: [...(c.id === 'en' && parts === 'vnqrp' ? 'qp' : parts)] as Part[] })) }
      const p = makePlan(s, topics)
      if (p) { made++; sound(s, p.cards); continue }
      refused++
      // Refused although there is twice the time for everything: that would be a mistake.
      const need = s.courses.reduce((a, c) => a + topics.filter((t) => t.c === c.id).reduce((b, t) => b + stepsOf(t, c).reduce((m, y) => m + y[2], 0) + 25, 0), 0)
      let days = 0; for (let d = s.start; d < Math.min(...s.courses.map((c) => c.exam)) - PAPERS; d++) if (!rest.includes(new Date(d * 864e5).getUTCDay())) days++
      assert.ok(need > days * hours * 60 * 0.45, `wrongly refused ${order} ${mix} ${rest} ${hours} ${on} ${parts}`)
    }
  assert.ok(made > 500 && refused > 100, `${made} made, ${refused} refused`)
  console.log(`    ${made} plans made, ${refused} refused`)
})

check('two courses a day really gives two, and papers come last', () => {
  const p = makePlan(base, topics)!, early = [...Map.groupBy(p.cards.filter((x) => x.d < START + 14), (x) => x.d).values()]
  assert.ok(early.every((x) => new Set(x.map((y) => y.c)).size >= 2))
  assert.ok(p.cards.filter((x) => x.kind === 'paper').every((x) => x.d >= p.done! || base.courses.some((c) => c.exam - x.d <= PAPERS)))
  assert.ok(p.cards.filter((x) => x.kind === 'paper').length > 5)
})

check('spreading what is left: ticks stay done, cards she placed stay put, papers keep counting', () => {
  const first = makePlan(base, topics)!, later = START + 21, ticked = new Set<string>()
  first.cards.filter((x) => x.d < later && x.d % 3).forEach((x) => x.steps.forEach((s) => ticked.add(x.key + ' ' + s[0])))
  ticked.add('p-sci 1a'); ticked.add('p-sci 1b')
  const kept = first.cards.filter((x) => x.kind === 'study' && x.d > later).slice(3, 6).map((x) => ({ ...x, d: later + 9, hand: true }))
  const s = { ...base, start: later, hours: 6 }, p = makePlan(s, topics, (k, x) => ticked.has(k + ' ' + x), kept)
  assert.ok(p); sound(s, p.cards, ticked, kept)
  assert.ok(!p.cards.some((x) => x.id === 'p-sci-1') && p.cards.some((x) => x.id === 'p-sci-2'))
  const all = new Set(first.cards.flatMap((x) => x.steps.map((y) => x.key + ' ' + y[0])))
  assert.ok(makePlan({ ...base, start: later }, topics, (k, x) => all.has(k + ' ' + x))!.cards.every((x) => x.kind === 'paper')) // only more papers are left
})

check('a finished topic is reviewed some days later, also when the plan is made again', () => {
  const x = makePlan(base, topics)!.cards.find((y) => y.c === 'sci' && y.kind === 'study' && !y.more)!, t = topics.find((y) => y.key === x.key)!, d = START - 1
  const p = makePlan(base, topics, (k, s) => k === t.key && s !== 'r', [], [{ ...x, d }])!
  assert.ok(p.cards.find((y) => y.id === 'r-' + t.key)!.d >= d + 4)
})

check('too little time says how many hours would do', () => {
  const s = { ...base, hours: 2 as number }, need = leastHours(s, topics)
  assert.strictEqual(makePlan(s, topics), null); assert.ok(need > 2 && makePlan({ ...s, hours: need }, topics) && !makePlan({ ...s, hours: need - 1 }, topics))
  assert.strictEqual(leastHours({ ...base, start: base.courses[0].exam - 5 }, topics), 0)
  for (const bad of [{ ...base, courses: [] }, { ...base, courses: [course('none', '2027-05-06', 'vnqr')] }, { ...base, courses: [course('sci', '2027-02-01', 'vnqrp')] }]) assert.ok(!makePlan(bad, topics)?.cards.length)
})

check('her own time for a topic is used', () => {
  const t: PlanTopic = { ...topics[0], min: 200 }, sum = stepsOf(t, base.courses[0]).reduce((a, x) => a + x[2], 0)
  assert.ok(Math.abs(sum - 200) <= 10)
})

check('new topics join a plan without moving anything', () => {
  const p = makePlan(base, topics)!, fresh = make('sci', 'New', '322 111'), s = { ...base, start: START + 10 }, add = addTopics(s, p.cards, fresh)
  assert.deepStrictEqual([...new Set(add.map((x) => x.key))], fresh.map((t) => t.key))
  assert.ok(add.every((x) => x.d >= s.start && x.d < base.courses[0].exam && !base.rest.includes(new Date(x.d * 864e5).getUTCDay())))
  assert.deepStrictEqual(addTopics({ ...s, start: base.courses[0].exam }, [], fresh), [])
})
console.log(n + ' exam plan checks passed')
