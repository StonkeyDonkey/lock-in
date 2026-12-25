// Where she is (the address after #), the open sheet, and the message at the bottom. The phone's Back button closes a sheet first.
import { useSyncExternalStore, type ReactNode } from 'react'
import { flushSync } from 'react-dom'

import { set } from './store'

type Toast = { id: number; text: string; undo?: () => void }
let ui: { route: string; sheet: { title: string; body: ReactNode } | null; toast: Toast | null } = { route: '', sheet: null, toast: null }
const subs = new Set<() => void>()
const show = (part: Partial<typeof ui>) => { ui = { ...ui, ...part }; subs.forEach((f) => f()) }
export const useUi = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => ui)

const here = () => { try { return decodeURIComponent(location.hash.slice(1)) } catch { return '' } }
export function startUi() {
  history.scrollRestoration = 'manual'
  ui.route = here()
  addEventListener('popstate', (e) => {
    if (location.hash.startsWith('#key=')) return location.reload() // a new private link, opened in this same tab
    const y = e.state?.y ?? 0, closing = !!ui.sheet && here() === ui.route
    flushSync(() => show({ route: here(), sheet: null }))
    if (!closing) scrollTo(0, y)
  })
}
/** Goes to a page: '', 'todo', 'cal', 'plan', 'course/<id>/<section>', 'topics/<id>', 'old'. */
export function go(route: string, replace = false) {
  const to = '#' + encodeURIComponent(route).replaceAll('%2F', '/')
  if (ui.sheet || replace) history.replaceState(null, '', to)
  else { history.replaceState({ y: scrollY }, ''); history.pushState(null, '', to) }
  show({ route, sheet: null })
  if (!replace) scrollTo(0, 0)
}
export function openSheet(title: string, body: ReactNode) {
  if (!ui.sheet) { history.replaceState({ y: scrollY }, ''); history.pushState({ y: scrollY }, '') }
  show({ sheet: { title, body } })
}
export const closeSheet = () => { if (ui.sheet) history.back() }

let timer = 0
export function toast(text: string, undo?: () => void) {
  clearTimeout(timer)
  show({ toast: { id: Date.now(), text, undo } })
  timer = window.setTimeout(() => show({ toast: null }), undo ? 7000 : 3500)
}
export const hideToast = () => show({ toast: null })
/** Saves changes and offers Undo. */
export function change(list: [key: string, value: unknown][], text: string) {
  const before = set(list)
  toast(text, () => { set(before); hideToast() })
}
