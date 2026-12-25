// Notifications on this device. The server sends them (backend/push.js); this asks for permission and
// tells the server where this device can be reached.
import { api, ApiError } from './api'

const OFF = 'lockin.remindersOff', FAILED = 'lockin.remindersFailed'
export type PushState = 'unsupported' | 'off' | 'blocked' | 'failed' | 'on'

/** Permission alone is not enough: she can turn reminders off here while the browser still allows them. */
export function pushState(): PushState {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return Notification.permission === 'granted' ? (localStorage.getItem(OFF) ? 'off' : localStorage.getItem(FAILED) ? 'failed' : 'on') : Notification.permission === 'denied' ? 'blocked' : 'off'
}

/** Must be called straight from a tap: iPhones ignore the question otherwise. */
export async function turnOnPush(): Promise<PushState> {
  if ((await Notification.requestPermission()) === 'granted') { localStorage.removeItem(OFF); await connectPush() }
  return pushState()
}

/** Gives the server this device's address. Safe to repeat: it runs at every start, so it repairs itself. */
export async function connectPush(): Promise<void> {
  if (!['on', 'failed'].includes(pushState())) return
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = (await reg.pushManager.getSubscription())
      ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes((await api.notify()).key) }))
    await api.notifyOn(sub.toJSON())
    localStorage.removeItem(FAILED)
  } catch (e) {
    // The browser said yes but nothing can be delivered here (a Huawei without Google's push). Being offline is not that.
    if (!(e instanceof ApiError) || e.message === 'bad_input') localStorage.setItem(FAILED, '1')
    throw e
  }
}

/** This device stops getting reminders. */
export async function disconnectPush(): Promise<void> {
  if (pushState() !== 'on') return
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()
  if (sub) { await api.notifyOff(sub.endpoint); await sub.unsubscribe() }
  localStorage.setItem(OFF, '1')
}

const bytes = (b64url: string) => Uint8Array.from(atob(b64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
