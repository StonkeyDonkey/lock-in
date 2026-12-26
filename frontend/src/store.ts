// Everything the app knows, on this device first: a change shows at once, is kept here, and goes to her account when it can.
import { useMemo, useSyncExternalStore } from 'react'

import { api, ApiError, API_URL, takeKey, type Change, type SyncAnswer } from './api'
import { dbAll, dbWrite } from './db'
import { join, topicsOf, type Course, type CourseView, type Item, type State, type View } from './model'

export type Snap = { ready: boolean; key: string; items: Item[]; courses: Course[]; state: State; synced: number; /** opened with a parent link: the server decides */ parent: boolean; problem: '' | 'offline' | 'signed_out' | 'server'; busy: boolean }
type Kept = { t: number; v: unknown }
type Copy = { items: Item[]; courses: Course[]; version: string; last: number; synced: number; offset: number; parent?: boolean }

let snap: Snap = { ready: false, key: takeKey(), items: [], courses: [], state: {}, synced: 0, parent: false, problem: '', busy: false }
let copy: Copy = { items: [], courses: [], version: '', last: 0, synced: 0, offset: 0 }
const times = new Map<string, number>(), unsent = new Set<string>(), subs = new Set<() => void>()
const show = (part: Partial<Snap>) => { snap = { ...snap, ...part }; subs.forEach((f) => f()) }
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const useApp = () => useSyncExternalStore(subscribe, () => snap)
export const getApp = () => snap

/** Her courses with everything applied, worked out once for each change. */
export function useCourses(): { courses: CourseView[]; items: View[]; state: State } {
  const { items, courses, state } = useApp()
  return useMemo(() => joined(items, courses, state), [items, courses, state])
}
let last: { of: [Item[], Course[], State]; is: { courses: CourseView[]; items: View[]; state: State } } | undefined
function joined(items: Item[], courses: Course[], state: State) {
  if (!last || last.of[0] !== items || last.of[1] !== courses || last.of[2] !== state) {
    const list = join(items, courses, state)
    last = { of: [items, courses, state], is: { courses: list, items: list.filter((c) => !c.old).flatMap((c) => c.items), state } }
  }
  return last.is
}
const topicMemo = new WeakMap<CourseView, ReturnType<typeof topicsOf>>()
/** A course's topics. The memo is safe because a change makes new CourseViews. */
export function topics(course: CourseView) {
  let t = topicMemo.get(course)
  if (!t) topicMemo.set(course, t = topicsOf(course, snap.state))
  return t
}

// Storage can be full or switched off. The app still works then, only without its memory.
const keep = (list: Parameters<typeof dbWrite>[0]) => dbWrite(list).catch((e) => console.error('Not saved on this device', e))

/** Saves changes: shown now, sent soon. null forgets a value. Returns what was there, for Undo. */
export function set(list: [key: string, value: unknown][]): [string, unknown][] {
  const now = Date.now() + copy.offset, before: [string, unknown][] = [], state = { ...snap.state }, writes: Parameters<typeof dbWrite>[0] = []
  for (const [key, value] of list) {
    const t = Math.max(now, (times.get(key) ?? 0) + 1), v = value === undefined ? null : value
    before.push([key, state[key] ?? null])
    state[key] = v; times.set(key, t); unsent.add(key)
    writes.push(['state', key, { t, v } satisfies Kept], ['unsent', key, 1])
  }
  show({ state })
  void keep(writes)
  soon()
  return before
}

let timer = 0
const soon = () => { clearTimeout(timer); timer = window.setTimeout(() => void sync(), 1200) }

/** Puts an answer from the server over what is here. A change made after we asked stays, and goes out next time. */
function take(a: SyncAnswer, sent: Change[]) {
  const writes: Parameters<typeof dbWrite>[0] = [], state = { ...snap.state }
  for (const [key, t] of sent) if (times.get(key) === t) { unsent.delete(key); writes.push(['unsent', key, undefined]) }
  for (const [key, t, v] of a.rows) if (!unsent.has(key)) { state[key] = v; times.set(key, t); writes.push(['state', key, { t, v } satisfies Kept]) }
  copy = { items: a.items ?? copy.items, courses: a.courses ?? copy.courses, version: a.version, last: a.last, synced: a.synced, parent: a.parent, offset: Math.abs(a.now - Date.now()) > 60_000 ? a.now - Date.now() : 0 }
  writes.push(['kv', 'copy', copy])
  void keep(writes)
  show({ items: copy.items, courses: copy.courses, synced: copy.synced, parent: !!copy.parent, problem: '', ...(a.rows.length ? { state } : {}) })
}

let running: Promise<void> | undefined, again = false
/** Sends what is waiting and fetches what is new. One at a time. */
export function sync(): Promise<void> {
  if (!snap.key || !API_URL) return Promise.resolve()
  if (running) { again = true; return running }
  return (running = (async () => {
    try {
      do {
        again = false
        const all = [...unsent], keys: string[] = []
        for (let size = 0; keys.length < Math.min(all.length, 400) && size < 150_000;) { const k = all[keys.length]; keys.push(k); size += k.length + JSON.stringify(snap.state[k] ?? null).length }
        const changes = keys.map((k): Change => [k, times.get(k) ?? Date.now(), snap.state[k] ?? null]), ask = { after: copy.last, version: copy.version }
        try { take(await api.sync({ ...ask, changes }), changes) } catch (e) {
          if (!(e instanceof ApiError) || e.message !== 'bad_input') throw e
          // One odd change must not hold up the others: send them one by one, and stop sending the refused one.
          for (const c of changes) await api.sync({ ...ask, changes: [c] }).then((a) => take(a, [c]), (x) => { if (!(x instanceof ApiError) || x.message !== 'bad_input') throw x; unsent.delete(c[0]); void keep([['unsent', c[0], undefined]]) })
        }
      } while (again || unsent.size)
    } catch (e) { failed(e) } finally { running = undefined }
  })())
}
function failed(e: unknown) {
  const why = e instanceof ApiError ? e.message : 'server'
  if (!(e instanceof ApiError)) console.error(e)
  show({ problem: why === 'offline' || why === 'signed_out' ? why : 'server' })
}

/** Asks the server to read Classroom now. Slow (some seconds), so it never holds up her own changes. */
export async function refresh(): Promise<void> {
  if (!snap.key || !API_URL || snap.busy) return
  show({ busy: true })
  try { take(await api.sync({ after: copy.last, version: copy.version, changes: [] }, true), []) } catch (e) { failed(e) } finally { show({ busy: false }) }
}

async function wake() {
  await sync()
  if (Date.now() + copy.offset - copy.synced > 5 * 60_000 && !snap.problem) await refresh()
}

export async function start() {
  try {
    const [kv, state, waiting] = await Promise.all([dbAll<Copy>('kv'), dbAll<Kept>('state'), dbAll('unsent')])
    copy = kv.find(([k]) => k === 'copy')?.[1] ?? copy
    const mine = { ...snap.state }
    for (const [k, x] of state) if (!times.has(k)) { mine[k] = x.v; times.set(k, x.t) }
    waiting.forEach(([k]) => unsent.add(k))
    show({ state: mine, items: copy.items, courses: copy.courses, synced: copy.synced, parent: !!copy.parent })
  } catch (e) { console.error('Nothing could be read from this device', e) }
  show({ ready: copy.synced > 0 || !snap.key })
  void navigator.storage?.persist?.().catch(() => {})
  await wake()
  show({ ready: true })
  addEventListener('online', () => void wake())
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void wake(); else if (unsent.size) void sync() })
  setInterval(() => { if (document.visibilityState === 'visible') void wake() }, 5 * 60_000)
}
