import type { Course, Item } from './model'

// The Apps Script address (ends in /exec); the only thing the app knows about the server.
export const API_URL: string = import.meta.env.VITE_API_URL || ''

export class ApiError extends Error {}
export type Change = [key: string, time: number, value: unknown]
export type SyncAnswer = { rows: Change[]; last: number; now: number; synced: number; version: string; courses?: Course[]; items?: Item[]; /** this is a parent link */ parent?: boolean }

const KEY = 'lockin.key'
/** The private link is opened once: it leaves the key here and disappears from the address bar. */
export function takeKey(): string {
  const key = /^#key=([\w-]{20,200})$/.exec(location.hash)?.[1]
  if (key) { localStorage.setItem(KEY, key); history.replaceState(null, '', location.pathname) }
  return localStorage.getItem(KEY) ?? ''
}

// Apps Script cannot answer a CORS preflight, so JSON travels as text/plain.
async function call<T>(body: Record<string, unknown>): Promise<T> {
  const text = JSON.stringify({ ...body, key: localStorage.getItem(KEY) })
  // Lets the last changes still go out when the app is being closed. Browsers allow 64 KB for that.
  const keepalive = document.visibilityState === 'hidden' && text.length < 20_000
  let res: Response
  try {
    res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: text, keepalive })
  } catch { throw new ApiError('offline') }
  const r = await res.json().catch(() => ({ ok: false, error: 'offline' }))
  if (!r.ok) throw new ApiError(r.error)
  return r.data as T
}

export const api = {
  sync: (body: { after: number; version: string; changes: Change[] }, refresh = false) => call<SyncAnswer>({ action: refresh ? 'refresh' : 'sync', ...body }),
  notify: () => call<{ key: string }>({ action: 'notify' }),
  notifyOn: (sub: PushSubscriptionJSON) => call<null>({ action: 'notifyOn', sub }),
  notifyOff: (endpoint: string) => call<null>({ action: 'notifyOff', endpoint }),
  notifyTest: () => call<{ sent: boolean; code: number }>({ action: 'notifyTest' }),
}
