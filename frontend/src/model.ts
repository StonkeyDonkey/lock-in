// What the screens show: the copy of Classroom (items) with everything she did (state) laid over it. No browser code here.
import type { Card } from './plan.ts'

export type Kind = 'note' | 'rec' | 'task' | 'q' | 'news'
/** One file or link that can be opened. `file` is what a download of it is called. */
export type Doc = { id: string; t: string; url?: string; dl?: string; file?: string; via?: string; a?: boolean; post?: string; text?: string }
export type Item = Doc & { c: string; kind: Kind; s: string; at: number; due?: number | null; type?: string; done?: boolean; /** returned by the teacher, which can happen to work that never came */ back?: boolean; files?: Doc[]; also?: string[]; topic?: string }
export type Course = { id: string; name: string; level: string; subjects: string[]; at: number; old: boolean; url?: string; gone?: boolean }
/** Her side: one value per key. The keys are listed in the build plan; the server checks them (STATE_KEY in backend/core.js). */
export type State = Record<string, any>

export type View = Item & { done: boolean; old: boolean; own: boolean; /** the date the teacher gave */ theirs: number | null; /** the teacher changed it after she set hers */ moved: boolean }
export type Source = 'notes' | 'work' | 'own'
export type Part = 'v' | 'n' | 'q' | 'r' | 'p'
export type CourseView = Course & { source: Source; sourceChosen: boolean; parts: Part[]; sets: number; confirmed: boolean; chans: { t: string; url: string }[]; show: Record<string, boolean>; items: View[]; hidden: View[] }
export type Hard = 1 | 2 | 3
export type Topic = { key: string; ids: string[]; c: string; s: string; t: string; notes: View[]; recs: View[]; sets: View[]; known: number; hard: Hard; miss: boolean; min?: number; own: boolean; at: number }

export const DAY = 864e5
export const LEVELS = ['Not done', 'Shaky', 'Good', '100%']
export const HARDNESS = ['', 'Easy', 'Medium', 'Hard']
export const PARTS: Record<Part, string> = { v: 'Videos', n: 'Notes', q: 'Practice questions', r: 'Quick reviews', p: 'Past papers' }

// ---- days: whole days since 1970, by this device's calendar ----
export const dayOf = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY }
export const say = (day: number, o: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(day * DAY).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' })
export const near = (day: number, today: number) => (day === today ? 'Today' : day === today + 1 ? 'Tomorrow' : day === today - 1 ? 'Yesterday' : say(day))
export const iso = (day: number) => new Date(day * DAY).toISOString().slice(0, 10)
export const fromIso = (text: string) => Date.parse(text) / DAY
/** "2026-12-26" and "23:59" on this device's clock. */
export const dueAt = (date: string, time: string) => { const [y, m, d] = date.split('-').map(Number), [h, min] = (time || '23:59').split(':').map(Number); return new Date(y, m - 1, d, h, min).getTime() }
export const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

/** What she set for an item. A post shown once for two keeps what she did to either (backend/remind.js does the same). */
export function setFor(state: State, prefix: string, item: { id: string; also?: string[] }) {
  for (const id of [item.id, ...(item.also ?? [])]) { const v = state[prefix + id]; if (v !== undefined && v !== null) return v }
}

export function join(items: Item[], courses: Course[], state: State): CourseView[] {
  const by = new Map<string, View[]>(courses.map((c) => [c.id, []]))
  const own: Item[] = Object.keys(state).filter((k) => k.startsWith('own:') && state[k]).map((k) => ({ ...state[k], id: k }))
  const hidden = new Map<string, View[]>(courses.map((c) => [c.id, []]))
  for (const i of [...items, ...own]) {
    const edit = setFor(state, 'edit:', i) ?? {}, date = setFor(state, 'date:', i), theirs = i.due ?? null, done = setFor(state, 'done:', i)
    const mine = date && (date.was ?? null) === theirs
    const v: View = { ...i, t: edit.t || i.t, kind: edit.kind || i.kind, s: edit.s ?? i.s, topic: edit.topic ?? i.topic, due: mine ? date.due ?? null : theirs, done: done === undefined ? !!i.done : !!done, moved: !!date && !mine, theirs, own: i.id.startsWith('own:'), old: false }
    ;(edit.hide ? hidden : by).get(i.c)?.push(v)
  }
  return courses.map((c) => {
    const my = state['course:' + c.id] ?? {}, list = by.get(c.id)!.sort((a, b) => b.at - a.at), has = (k: Kind) => list.some((i) => i.kind === k)
    const old = my.old ?? c.old, subjects: string[] = my.subjects ?? c.subjects, english = subjects.includes('English')
    // Science notes are its topics. English is learned through practice, so its notes are not.
    const source: Source = my.source ?? (has('note') && !english ? 'notes' : has('task') || has('q') ? 'work' : 'own')
    const parts: Part[] = my.parts ?? [...(has('rec') && !english ? ['v'] : []), ...(source === 'notes' ? ['n'] : []), 'q', ...(english ? [] : ['r']), 'p']
    list.forEach((i) => { i.old = old })
    return { ...c, name: my.name || c.name, level: my.level || c.level, subjects, old, source, sourceChosen: !!my.source, parts, sets: my.sets ?? (english ? 3 : 1), confirmed: !!my.ok, chans: my.chans ?? [], show: my.show ?? {}, items: list, hidden: hidden.get(c.id)! }
  }).sort((a, b) => Number(a.old) - Number(b.old) || b.at - a.at || a.name.localeCompare(b.name))
}

// ---- topics ----

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*'
const DATES = new RegExp(`\\b\\d{1,2}[/.-]\\d{1,2}(?:[/.-]\\d{2,4})?\\b|\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}(?:\\s+\\d{4})?\\b|\\b${MONTH}\\s+(?:\\d{1,2}(?:st|nd|rd|th)?|\\d{4})\\b`, 'gi')
/** "Energy, part 1 (handwritten) 18/12" is about "Energy". */
export function tidy(title: string): string {
  const t = title.replace(/_/g, ' ').replace(/\([^)]*\)/g, ' ').replace(DATES, ' ').replace(/[,\s-]*\b(?:part|pt)\.?\s*\d+\b/gi, ' ').replace(/\s+rec(?:or|o)?dings?\s*$/i, ' ').replace(/\s+/g, ' ').replace(/^[\s,:;.–-]+|[\s,:;.–-]+$/g, '')
  return t || title.trim()
}
const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const EMPTY = /^(?:bio|biology|chem|chemistry|phy|physics|english|maths?|science|class|lesson|session|lecture|online|live|rec(?:or|o)?dings?|video|office|hours?|part|revision|notes?|summary|hw|homework|cw|classwork|quiz|mock|exam|questions?|past|papers?|classified|worksheet|sheet|answers?|ms|qp|mark|scheme|igcse|handwritten|hamdwritten|written|full|solving|course|plan|cs|ch|chapter|ol|al|the|a|an|and|of|in|on|to|for|with|\d+)$/
/** The words of a title that say what it is about. "Bio class 5" has none. */
const about = (t: string) => plain(tidy(t)).split(' ').filter((w) => w && !EMPTY.test(w))
/** The short first line under a title: "Bonding". */
export const lineOf = (text = '') => { const l = text.split('\n')[0].trim(); return l.length <= 60 && !/https?:|pass\s*(?:code|word)/i.test(l) ? l : '' }
/** What a post is about: its title, else the line under it, else its file. "21/11 Chemistry class 2" with "Bonding" under it is Bonding. */
function says(i: View, items: View[]): string {
  const file = (name = '') => { const n = name.replace(/\.\w{2,4}$/, ''); return /\bch(?:apter|\.)?\s*\d.*/i.exec(n)?.[0] ?? n }
  const post = i.id.split(':')[1], mates = i.id.startsWith('m:') ? items.filter((o) => o !== i && o.id.split(':')[1] === post) : []
  return [i.t, lineOf(i.text), file(i.file), ...mates.map((o) => file(o.file))].find((t) => about(t).length) ?? ''
}
const covers = (a: string[], b: string[]) => a.length > 0 && a.every((w) => b.includes(w))

export function topicsOf(course: CourseView, state: State): { topics: Topic[]; removed: Topic[]; loose: View[] } {
  const prefix = 'topic:' + course.id + ':', from = (id: string) => state[prefix + id] ?? {}
  const wanted = (i: View) => (course.source === 'notes' ? i.kind === 'note' && !/\b(?:course plan|syllabus|timetable|schedule)\b/i.test(i.t) : course.source === 'work' ? i.kind === 'q' || i.kind === 'task' : false)
  type Seed = { id: string; t: string; s: string; at: number; item?: View }
  const seeds: Seed[] = course.items.filter(wanted).map((i) => ({ id: i.id, t: says(i, course.items), s: i.s, at: i.at, item: i }))
  for (const k of Object.keys(state)) if (k.startsWith(prefix) && state[k]?.own) seeds.push({ id: k.slice(prefix.length), t: state[k].name, s: state[k].s, at: state[k].at })
  const old = (a: { at: number }, b: { at: number }) => a.at - b.at, same = (a: string, b: string) => a === b || a === 'General' || b === 'General'
  // A lesson without notes is a topic too: the first recording that says what it is about stands for it.
  if (course.source === 'notes') for (const i of course.items.filter((x) => x.kind === 'rec' && x.topic === undefined).sort(old)) {
    const t = says(i, course.items), words = about(t)
    if (words.length && !seeds.some((x) => same(x.s, i.s) && (covers(about(x.t), words) || covers(words, about(x.t))))) seeds.push({ id: i.id, t, s: i.s, at: i.at, item: i })
  }
  const seeded = new Set(seeds.map((x) => x.id))
  seeds.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))

  // Same title and subject: one topic. Hers wins: `alone` splits it, `into` joins it to another.
  const known = new Map(seeds.map((x) => [x.id, x]))
  const groupOf = (x: Seed, hops = 0): string => {
    const to = from(x.id).into && known.get(from(x.id).into)
    if (to && to !== x && hops < 5) return groupOf(to, hops + 1)
    return !x.item || !x.t || from(x.id).alone ? 'id ' + x.id : x.s + '|' + plain(tidy(x.t))
  }
  const groups = new Map<string, Seed[]>()
  for (const x of seeds) { const g = groupOf(x); groups.set(g, [...(groups.get(g) ?? []), x]) }

  const all: Topic[] = [], off = new Set<Topic>()
  for (const members of groups.values()) {
    // The one the others were joined to gives the name.
    const lead = members.find((m) => !from(m.id).into) ?? members[0], ids = [lead, ...members.filter((m) => m !== lead)].map((m) => m.id)
    const first = (prefix: string) => { for (const id of ids) { const v = state[prefix + id]; if (v !== undefined && v !== null) return v } }
    const my = Object.assign({}, ...ids.filter((id) => !from(id).into).reverse().map(from)) // a joined topic takes the other's name
    const topic: Topic = { key: lead.id, ids, c: course.id, s: lead.s, t: my.t || (lead.item ? (lead.t ? tidy(lead.t) : lead.item.t) : lead.t), notes: [], recs: [], sets: [], known: first('known:') ?? 0, hard: first('hard:') ?? 2, miss: false, min: my.min, own: !lead.item, at: lead.at }
    members.forEach((m) => m.item && (m.item.kind === 'note' ? topic.notes : m.item.kind === 'rec' ? topic.recs : topic.sets).push(m.item))
    all.push(topic)
    if (my.off) off.add(topic)
  }

  // Everything else joins the topic it is about: her choice, then the title, then (for lessons that only say "Bio class") the nearest date.
  const topics = all.filter((t) => !off.has(t)), loose: View[] = []
  const names = topics.map((t) => [t, about(t.t)] as const)
  for (const i of course.items) {
    if (seeded.has(i.id) || i.kind === 'news' || i.kind === 'task') continue
    const words = about(says(i, course.items))
    let to = i.topic ? all.find((t) => t.ids.includes(i.topic!)) : undefined
    if (!to && i.topic !== '') {
      to = names.filter(([t, w]) => same(t.s, i.s) && (covers(w, words) || covers(words, w))).sort((a, b) => b[1].filter((w) => words.includes(w)).length - a[1].filter((w) => words.includes(w)).length)[0]?.[0]
      if (!to && i.kind === 'rec' && !words.length) to = topics.filter((t) => !t.own && t.s === i.s && Math.abs(t.at - i.at) <= 3 * DAY).sort((a, b) => Math.abs(a.at - i.at) - Math.abs(b.at - i.at))[0]
    }
    if (to) (i.kind === 'rec' ? to.recs : i.kind === 'note' ? to.notes : to.sets).push(i)
    else loose.push(i)
  }
  all.forEach((t) => { t.recs.sort(old); t.notes.sort(old); t.sets.sort(old); t.miss = t.known < 2 && (t.notes.length > 0 || t.known === 1) || t.recs.some((r) => !r.done) })
  return { topics, removed: [...off], loose }
}

/** The ids a rating of this item is saved under: its whole topic when it belongs to one, so rating either is the same thing. */
export const ratedAs = (item: View, topics: Topic[]) => topics.find((t) => t.ids.includes(item.id))?.ids ?? [item.id]
export const knownOf = (state: State, ids: string[], prefix: 'known:' | 'hard:' = 'known:'): number => { for (const id of ids) { const v = state[prefix + id]; if (v !== undefined && v !== null) return v } return prefix === 'hard:' ? 2 : 0 }

// ---- what her parents see ----

export type Followed = Item & { place: string; due: number | null; exam: boolean; sitting: boolean; own: boolean; handed: boolean; ticked: boolean }
/**
 * Every homework and exam in her current classes. Classroom's word comes first: what she hid, moved or gave a later date is
 * still here, with the teacher's date, and only Classroom says it was handed in. (backend/remind.js does the same for messages.)
 */
export function followed(items: Item[], courses: CourseView[], state: State): Followed[] {
  const open = new Map(courses.filter((c) => !c.old).map((c) => [c.id, c.name])), hand: Item[] = Object.keys(state).filter((k) => k.startsWith('own:') && state[k]).map((k) => ({ ...state[k], id: k }))
  return [...items, ...hand].filter((i) => i.kind === 'task' && open.has(i.c)).map((i) => {
    const own = i.id.startsWith('own:'), date = setFor(state, 'date:', i), theirs = i.due ?? null, hers = date && (own ? (date.was ?? null) === theirs : !theirs)
    return { ...i, t: setFor(state, 'edit:', i)?.t || i.t, place: open.get(i.c)!, due: hers ? date.due ?? null : theirs, exam: isExam(i), sitting: isSitting(i), own, handed: !own && !!i.done, ticked: !!setFor(state, 'done:', i) }
  })
}
/** Work added by hand has nowhere to be handed in, so there her tick is enough. */
export const unsettled = (x: Followed) => !x.handed && !(x.own && x.ticked)
export const standing = (x: Followed) => (x.handed ? (x.back ? 'Returned by teacher' : 'Handed in') : x.ticked ? 'She says done' : x.own ? 'Not done' : 'Not handed in')

/** The last 7 days: steps of her study plan, and the lessons posted. `starts`: the plan's first day, when it is still ahead. */
export function studied(courses: CourseView[], state: State, today: number) {
  const id = state.plan?.id, cards: Card[] = id ? Object.keys(state).filter((k) => k.startsWith(`card:${id}:`) && state[k]).map((k) => state[k]) : []
  const count = (list: Card[]) => { const steps = list.flatMap((x) => x.steps.map((s) => !!state[`step:${x.key}:${s[0]}`])); return { done: steps.filter(Boolean).length, all: steps.length } }
  const lessons = courses.filter((c) => !c.old).flatMap((c) => {
    const topics = topicsOf(c, state).topics
    return c.items.filter((i) => (i.kind === 'note' || i.kind === 'rec') && !i.own && i.via !== 'none' && dayOf(i.at) > today - 7)
      .map((item) => ({ item, ok: item.kind === 'rec' ? item.done : knownOf(state, ratedAs(item, topics)) > 0 }))
  })
  return { lessons, plan: id ? { ...count(cards.filter((x) => x.d > today - 7 && x.d <= today)), today: count(cards.filter((x) => x.d === today)), starts: cards.length && cards.every((x) => x.d > today) ? Math.min(...cards.map((x) => x.d)) : null } : null }
}

// ---- small things the screens share ----

/** Map.groupBy, for browsers from before late 2023. */
export function groupBy<T, K>(list: T[], key: (x: T) => K): Map<K, T[]> {
  const out = new Map<K, T[]>()
  for (const x of list) { const k = key(x), g = out.get(k); if (g) g.push(x); else out.set(k, [x]) }
  return out
}

/** A test, on Classroom or added by hand. */
export const isExam = (i: Item) => i.type === 'Exam' || i.type === 'Quiz'
/** An exam added by hand: something she goes to, so it is never late (backend/remind.js does the same). */
export const isSitting = (i: Item) => i.id.startsWith('own:') && isExam(i)
/** "Tomorrow at 10:00 AM". For an exam the end of the day stands for "the time isn't known". */
export const whenOf = (i: Item, today: number) => near(dayOf(i.due!), today) + (isSitting(i) && clock(i.due!) === '11:59 PM' ? '' : ' at ' + clock(i.due!))
export const isLate = (i: View, now: number) => !i.done && !!i.due && i.due <= now && !isSitting(i)
export const tone = (s: string) => (['Biology', 'Chemistry', 'Physics', 'English'].includes(s) ? s : 'General')
/** The passcode in a teacher's message, if there is one. */
export const passcode = (text = '') => /pass\s*(?:code|word)\s*(?:is)?\s*[:：=-]?\s*([^\s,;]+)/i.exec(text)?.[1] ?? ''
export const webLink = (text: string) => { const u = text.trim(); return /^https?:\/\/[^\s"<>]+\.[^\s"<>]+$/i.test(u) ? u : '' }

const CH = { cog: ['Cognito', 'Cognitoedu'], haz: ['Science with Hazel', 'sciencewithhazel'], sho: ['Science Shorts', 'ScienceShorts'], amo: ['Amoeba Sisters', 'AmoebaSisters'], est: ['Miss Estruch', 'MissEstruchBiology'], phy: ['Physics Online', 'PhysicsOnline'] }
// Checked on 25 December 2026: each channel exists and searching inside it works.
const CHANNELS: Record<string, string[][]> = { 'IGCSE Biology': [CH.cog, CH.haz, CH.sho, CH.amo], 'IGCSE Chemistry': [CH.cog, CH.haz, CH.sho], 'IGCSE Physics': [CH.cog, CH.phy, CH.sho], 'A-level Biology': [CH.est, CH.haz, CH.amo] }
/** Ready search words, and places to look. */
export function videoSearch(course: CourseView, subject: string, title: string) {
  const about = tidy(title), kind = `${course.level} ${subject && subject !== 'General' ? subject : course.subjects.length === 1 ? course.subjects[0] : ''}`.trim(), words = `${about} ${kind} explained`, q = encodeURIComponent
  const inside = (url: string) => (/^https:\/\/(?:www\.|m\.)?youtube\.com\/@[^/?#]+/.exec(url)?.[0] ?? '')
  return { words, all: 'https://www.youtube.com/results?search_query=' + q(words),
    channels: [...(CHANNELS[kind] ?? []).map(([t, at]) => ({ t, url: `https://www.youtube.com/@${at}/search?query=${q(about)}` })), ...course.chans.map((c) => ({ t: c.t, url: inside(c.url) ? `${inside(c.url)}/search?query=${q(about)}` : c.url }))] }
}
