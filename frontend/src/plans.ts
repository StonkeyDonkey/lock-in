// The exam plan as it is saved: her choices, the cards on their days, and spreading what is left again.
import type { CourseView, State } from './model'
import { addTopics, makePlan, stepsOf, type Card, type Mix, type Order, type PlanTopic, type Setup } from './plan'
import { topics } from './store'

/** `on`: the courses she chose, each with the day of its first exam (0 until she gives one). */
export type Choices = { start: number; hours: number; rest: number[]; order: Order; mix: Mix; on: Record<string, number> }
export type Saved = { id: string; setup: Choices; draft?: Choices }

export const tickedIn = (state: State) => (key: string, step: string) => !!state[`step:${key}:${step}`]
export const cardsOf = (state: State, id: string): Card[] => (id ? Object.keys(state).filter((k) => k.startsWith(`card:${id}:`) && state[k]).map((k) => state[k]) : [])
export const left = (state: State, x: Card) => x.steps.filter((s) => !tickedIn(state)(x.key, s[0]))
export const chosen = (all: CourseView[], c: Choices) => all.filter((x) => x.id in c.on)
export const setupOf = (all: CourseView[], c: Choices): Setup => ({ ...c, courses: chosen(all, c).map((x) => ({ id: x.id, exam: c.on[x.id], parts: x.parts, sets: x.sets })) })
export const topicsIn = (all: CourseView[], c: Choices): PlanTopic[] => chosen(all, c).flatMap((x) => topics(x).topics.map((t) => ({ key: t.key, c: x.id, s: t.s, t: t.t, hard: t.hard, videos: t.recs.length, notes: t.notes.length, miss: t.miss, min: t.min })))

/** What stays when a plan is made again: cards she placed herself, and what is already ticked. */
function staying(state: State, cards: Card[], today: number) {
  const kept: Card[] = [], history: Card[] = []
  const did = (x: Card) => history.push({ ...x, d: Math.min(x.d, today) }) // finished early: it belongs to today, not to its planned day
  for (const x of cards) {
    const open = left(state, x)
    if (!open.length) did(x)
    else if (x.kind === 'own') kept.push({ ...x, d: Math.max(x.d, today) })
    else if (x.hand && x.d >= today) kept.push(x)
    else if (open.length < x.steps.length) { const done = x.steps.filter((s) => !open.includes(s)); did({ ...x, steps: done, m: done.reduce((a, s) => a + s[2], 0) }) }
  }
  return { kept, history }
}
/** Tries the choices, keeping ticks and the cards she placed. */
export function attempt(all: CourseView[], state: State, c: Choices, id: string, today: number) {
  const { kept, history } = staying(state, cardsOf(state, id), today), setup = { ...setupOf(all, c), start: Math.max(c.start, today) }
  return { setup, kept, history, plan: makePlan(setup, topicsIn(all, c), tickedIn(state), kept, history) }
}
/** The changes that put a plan in place of the one before. */
export function saving(state: State, old: string, c: Choices, tried: ReturnType<typeof attempt>): [string, unknown][] {
  const id = old || crypto.randomUUID().slice(0, 8), now = new Map([...tried.history, ...tried.kept, ...(tried.plan?.cards ?? [])].map((x) => [`card:${id}:${x.id}`, x]))
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  return [['plan', { id, setup: c } satisfies Saved], ...cardsOf(state, old).filter((x) => !now.has(`card:${old}:${x.id}`)).map((x): [string, unknown] => [`card:${old}:${x.id}`, null]), ...[...now].filter(([k, x]) => !same(state[k], x))]
}
/** Topics that arrived after the plan was made. */
export function unplanned(all: CourseView[], state: State, saved: Saved, cards: Card[]): PlanTopic[] {
  const has = new Set(cards.map((x) => x.key)), setup = setupOf(all, saved.setup), ticked = tickedIn(state)
  return topicsIn(all, saved.setup).filter((t) => { const steps = stepsOf(t, setup.courses.find((c) => c.id === t.c)!); return !has.has(t.key) && steps.some((s) => !ticked(t.key, s[0])) })
}
export const adding = (all: CourseView[], state: State, saved: Saved, cards: Card[], fresh: PlanTopic[], today: number) => addTopics({ ...setupOf(all, saved.setup), start: Math.max(today, saved.setup.start) }, cards, fresh, tickedIn(state))
