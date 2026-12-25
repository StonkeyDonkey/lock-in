// The exam plan: which topic on which day. No browser code here. Days are whole days since 1970.
import type { Hard, Part } from './model.ts'

export type Mix = 'two' | 'block' | 'one'
export type Order = 'hard' | 'weak' | 'book'
export type PlanCourse = { id: string; exam: number; parts: Part[]; sets: number }
export type Setup = { start: number; courses: PlanCourse[]; order: Order; mix: Mix; rest: number[]; hours: number }
export type PlanTopic = { key: string; c: string; s: string; t: string; hard: Hard; videos: number; notes: number; miss: boolean; /** her own total for the topic, in minutes */ min?: number }
/** v0.. a video, n the notes, q0.. practice questions, r a review; for a past paper 3a (solve) and 3b (mark). */
export type Step = [id: string, label: string, min: number]
export type Card = { id: string; d: number; n: number; kind: 'study' | 'review' | 'paper' | 'own'; c: string; key: string; t: string; m: number; steps: Step[]; /** goes on another day */ more?: boolean; /** she moved or added it, so a new plan leaves it alone */ hand?: boolean }
export type Plan = { cards: Card[]; /** the first day with every topic studied */ done: number | null; days: number }
export type Ticked = (key: string, step: string) => boolean

export const PAPERS = 14 // days before an exam kept free of new topics, for past papers
const REVIEW = 25, PAPER = 100
const never: Ticked = () => false

/** What she does for a topic: watch, read, then practice questions; only the parts she included. Minutes are of studying, not of video. */
export function stepsOf(t: PlanTopic, course: PlanCourse): Step[] {
  const has = (x: Part) => course.parts.includes(x), size = [0, 0.8, 1, 1.3][t.hard], out: Step[] = []
  if (has('v')) for (let k = 0; k < t.videos; k++) out.push(['v' + k, t.videos > 1 ? `Watch video ${k + 1}` : 'Watch the video', 45])
  if (has('n') && t.notes) out.push(['n', t.notes > 1 ? `Read ${t.notes} notes` : 'Read the notes', 20 + 10 * t.notes])
  if (has('q')) for (let k = 0; k < course.sets; k++) out.push(['q' + k, course.sets > 1 ? `Practice questions ${k + 1}` : 'Practice questions', 40])
  const total = out.reduce((a, x) => a + x[2], 0), scale = t.min ? t.min / total : size
  return out.map(([id, label, m]) => [id, label, Math.max(5, Math.round((m * scale) / 5) * 5)])
}

type Sitting = { t: PlanTopic; k: number; last: boolean; steps: Step[]; m: number }
/** Steps go together until a sitting is full, so a big topic takes two or three sittings and practice is always last. */
function sittings(t: PlanTopic, steps: Step[], max: number): Sitting[] {
  const out: Step[][] = [[]]; let sum = 0
  for (const x of steps) { if (sum && sum + x[2] > max) { out.push([]); sum = 0 } out.at(-1)!.push(x); sum += x[2] }
  return out.filter((x) => x.length).map((s, k, all) => ({ t, k, last: k === all.length - 1, steps: s, m: s.reduce((a, x) => a + x[2], 0) }))
}

function sorted(list: PlanTopic[], order: Order): PlanTopic[] {
  if (order === 'book') return list
  if (order === 'weak') return [...list].sort((x, y) => Number(y.miss) - Number(x.miss) || y.hard - x.hard)
  // Two hard ones, then an easy one, so no week is all hard.
  const h = [...list].sort((x, y) => y.hard - x.hard), out: PlanTopic[] = []
  while (h.length) { out.push(...h.splice(0, 2)); if (h.length) out.push(h.pop()!) }
  return out
}

/**
 * The plan with at most `setup.hours` a day, or null when something doesn't fit.
 * `ticked` steps are left out. `kept` cards are ones she placed herself: they stay, and their time is taken off that day.
 */
/** `finished`: cards already ticked, so their reviews come some days after them. */
export function makePlan(setup: Setup, topics: PlanTopic[], ticked: Ticked = never, kept: Card[] = [], finished: Card[] = []): Plan | null {
  const cap = setup.hours * 60, C = [...setup.courses].sort((a, b) => a.exam - b.exam || (a.id < b.id ? -1 : 1))
  const mine = (c: PlanCourse) => topics.filter((t) => t.c === c.id), has = (c: PlanCourse, x: Part) => c.parts.includes(x)
  const studies = new Map(C.map((c) => [c.id, mine(c).some((t) => stepsOf(t, c).length > 0)]))
  if (!C.length || C.some((c) => !studies.get(c.id) && !has(c, 'p'))) return null
  const max = setup.mix === 'two' && C.length > 1 ? Math.max(60, (cap - 30) / 2) : Math.min(110, cap - 30)

  const placed = new Set(kept.flatMap((x) => x.steps.map((s) => x.key + ' ' + s[0]))), gone = (key: string, step: string) => ticked(key, step) || placed.has(key + ' ' + step)
  const busy = new Map<number, number>()
  kept.forEach((x) => { if (x.steps.some((s) => !ticked(x.key, s[0]))) busy.set(x.d, (busy.get(x.d) ?? 0) + x.m) })
  const back: { t: PlanTopic; c: PlanCourse; day: number }[] = []
  const gap = (c: PlanCourse, day: number) => Math.max(4, Math.round((c.exam - day) * 0.2))
  const q = new Map(C.map((c) => {
    // Subjects of one course go side by side, each in the chosen order.
    const subjects = [...new Set(mine(c).map((t) => t.s))]
    const list = subjects.flatMap((s) => sorted(mine(c).filter((t) => t.s === s), setup.order).map((t, i, a) => [(i + 0.5) / a.length, t] as const)).sort((a, b) => a[0] - b[0]).map((x) => x[1])
    return [c.id, list.flatMap((t) => {
      const all = stepsOf(t, c), left = all.filter((s) => !gone(t.key, s[0]))
      // Already studied, or studied on a card she placed: only its review is left.
      if (!left.length && all.length && has(c, 'r') && !gone(t.key, 'r')) back.push({ t, c, day: Math.max(setup.start, ...[...kept, ...finished].filter((x) => x.key === t.key).map((x) => x.d + gap(c, x.d))) })
      return sittings(t, left, max)
    })]
  }))
  back.forEach((b) => { b.day = Math.min(b.day, b.c.exam - 1) })

  const papers = new Map(C.map((c) => {
    let k = 0
    for (let i = 1; i < 200; i++) if (gone('p-' + c.id, i + 'a')) k = i
    return [c.id, k]
  })), nextPaper = new Map<string, number>()
  const cards: Card[] = [], last = C.at(-1)!.exam
  let n = 0, done: number | null = null
  for (let d = setup.start; d < last; d++) {
    if (C.some((c) => c.exam - d <= PAPERS && q.get(c.id)!.length) || back.some((b) => b.c.exam <= d)) return null
    if (setup.rest.includes(new Date(d * 864e5).getUTCDay())) continue
    const items: Card[] = []; let left = cap - (busy.get(d) ?? 0)
    const put = (x: Omit<Card, 'd' | 'n'>) => { items.push({ ...x, d, n: 0 }); left -= x.m }
    const paper = (c: PlanCourse) => {
      const k = papers.get(c.id)! + 1
      papers.set(c.id, k); nextPaper.set(c.id, n + 3)
      put({ id: `p-${c.id}-${k}`, kind: 'paper', c: c.id, key: 'p-' + c.id, t: 'Past paper ' + k, m: PAPER, steps: [[k + 'a', 'Solve it, timed', 60], [k + 'b', 'Mark it and list mistakes', 40]] })
    }
    const hasPaper = () => items.some((x) => x.kind === 'paper')
    const study = (c: PlanCourse) => {
      const x = q.get(c.id)!.shift()
      if (!x) { if (!hasPaper()) paper(c); return }
      put({ id: `s-${x.t.key}-${x.steps[0][0]}`, kind: 'study', c: c.id, key: x.t.key, t: x.t.t, m: x.m, steps: x.steps, more: !x.last })
      if (x.last && has(c, 'r') && !gone(x.t.key, 'r')) back.push({ t: x.t, c, day: d + gap(c, d) })
    }
    const open = C.filter((c) => q.get(c.id)!.length), all = !open.length
    if (all && done === null) done = d
    // A course with only past papers takes a turn too, at most every third study day.
    const turns = setup.mix === 'one' ? open : C.filter((c) => q.get(c.id)!.length || (!studies.get(c.id) && !all && c.exam > d && n >= (nextPaper.get(c.id) ?? 0)))
    const L = C.length, turn = setup.mix === 'two' ? [C[n % L], C[(n + 1) % L]] : setup.mix === 'block' ? [C[Math.floor(n / 3) % L]] : [open[0]]
    const today = [...new Set([...turn, ...turns])].filter((c) => turns.includes(c)).slice(0, setup.mix === 'two' ? 2 : 1)
    for (const c of today) if ((q.get(c.id)![0]?.m ?? PAPER) <= left) study(c)
    const due = hasPaper() ? undefined : C.filter((c) => has(c, 'p') && c.exam > d && (all || c.exam - d <= PAPERS)).sort((a, b) => papers.get(a.id)! - papers.get(b.id)! || a.exam - b.exam)[0]
    // On a short day a paper leaves no room for a review, so reviews that are due go first.
    if (due && left >= PAPER + (back.some((b) => b.day <= d) ? REVIEW : 0)) paper(due)
    for (let k = 0; k < back.length;) {
      if (back[k].day > d || left < REVIEW) { k++; continue }
      const { t, c } = back.splice(k, 1)[0]
      put({ id: 'r-' + t.key, kind: 'review', c: c.id, key: t.key, t: t.t, m: REVIEW, steps: [['r', 'Redo wrong questions from memory', REVIEW]] })
    }
    for (const c of today) while (q.get(c.id)!.length && q.get(c.id)![0].m <= left) study(c)
    // Two sittings of a topic on one day are one card.
    const one: Card[] = []
    for (const x of items) {
      const y = x.kind === 'study' ? one.find((o) => o.kind === 'study' && o.key === x.key) : undefined
      if (y) { y.steps = [...y.steps, ...x.steps]; y.m += x.m; y.more = x.more } else one.push(x)
    }
    one.forEach((x, i) => { x.n = i })
    cards.push(...one); back.sort((a, b) => a.day - b.day); n++
  }
  return C.some((c) => q.get(c.id)!.length) || back.length ? null : { cards, done, days: n }
}

/** The fewest hours a day that would fit, or 0 when even 8 don't. */
export const leastHours = (setup: Setup, topics: PlanTopic[], ticked: Ticked = never, kept: Card[] = [], finished: Card[] = []) => [2, 3, 4, 5, 6, 7, 8].find((h) => h > setup.hours && makePlan({ ...setup, hours: h }, topics, ticked, kept, finished)) ?? 0

/** Puts new topics into a plan without moving anything: each on the first study day with room, or else the emptiest one in time for its exam. */
export function addTopics(setup: Setup, cards: Card[], fresh: PlanTopic[], ticked: Ticked = never): Card[] {
  const load = new Map<number, number>(), out: Card[] = [], cap = setup.hours * 60
  cards.forEach((x) => load.set(x.d, (load.get(x.d) ?? 0) + x.m))
  for (const t of fresh) {
    const c = setup.courses.find((x) => x.id === t.c)
    if (!c) continue
    let from = setup.start
    for (const x of sittings(t, stepsOf(t, c).filter((s) => !ticked(t.key, s[0])), Math.max(60, cap / 2))) {
      const days: number[] = []
      for (let d = from; d < c.exam; d++) if (!setup.rest.includes(new Date(d * 864e5).getUTCDay())) days.push(d)
      const room = (d: number) => cap - (load.get(d) ?? 0)
      const d = days.find((y) => room(y) >= x.m) ?? [...days].sort((a, b) => room(b) - room(a) || a - b)[0]
      if (d === undefined) break // its exam has passed
      out.push({ id: `s-${t.key}-${x.steps[0][0]}`, d, n: 50, kind: 'study', c: c.id, key: t.key, t: t.t, m: x.m, steps: x.steps, more: !x.last })
      load.set(d, (load.get(d) ?? 0) + x.m); from = d
    }
  }
  return out
}
