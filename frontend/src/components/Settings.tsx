import { useState } from 'react'

import { api } from '../api'
import { clock, dayOf, near } from '../model'
import { connectPush, disconnectPush, pushState, turnOnPush, type PushState } from '../push'
import { refresh, set, useApp } from '../store'
import { toast } from '../ui'
import { today } from './Rows'

export const COLOURS = [['purple', 'Purple', '#7053d4'], ['pink', 'Pink', '#d6336c'], ['blue', 'Blue', '#2a6bea']] as const
export const saveMe = (state: Record<string, any>, part: Record<string, unknown>) => set([['me', { ...state.me, ...part }]])
export const updated = (at: number) => (at ? `${near(dayOf(at), today())}, ${clock(at)}` : 'Not yet')

export function Colours() {
  const { state } = useApp(), now = state.me?.colour ?? 'purple'
  return <div className="sw" role="group" aria-label="App colour">{COLOURS.map(([id, name, c]) => <button key={id} type="button" aria-label={name} aria-pressed={now === id} onClick={() => saveMe(state, { colour: id })}><i style={{ background: c }} /></button>)}</div>
}

export function Reminders() {
  const { parent } = useApp(), [now, setNow] = useState<PushState>(pushState), [busy, setBusy] = useState(false)
  const run = async (work: () => Promise<unknown>) => { setBusy(true); try { await work() } catch { toast(pushState() === 'failed' ? 'Reminders can’t reach this device.' : 'That didn’t work. Check the internet and try again.') } finally { setBusy(false); setNow(pushState()) } }
  if (now === 'unsupported' && /iPhone|iPad/.test(navigator.userAgent)) return <p className="calm">On an iPhone, reminders work from the Home Screen: tap Share, then Add to Home Screen. Open Lock-in from there and paste your private link once.</p>
  if (now === 'unsupported') return <p className="calm">This browser can’t show reminders. Open the app in Chrome on this device.</p>
  if (now === 'blocked') return <p className="calm">Reminders are blocked on this device. Allow notifications for this app in the browser’s settings, then come back.</p>
  if (now === 'failed') return <div className="calm"><b>Reminders can’t reach this device</b><small>Turn them on on your other device, or try again here.</small><div className="chan"><button className="pill" disabled={busy} onClick={() => void run(connectPush)}>Try again</button></div></div>
  if (now === 'off') return <button className="wide solid" disabled={busy} onClick={() => void run(turnOnPush)}>Turn on reminders here</button>
  return (
    <div className="calm">
      <b>Reminders are on</b><small>{parent ? 'At 6 PM the day before something is due, and 2 hours before if it isn’t handed in.' : 'Every day at 10 AM with everything that is due, and 2 hours before each deadline.'}</small>
      <div className="chan">
        <button className="pill" disabled={busy} onClick={() => void run(async () => { const r = await api.notifyTest(); toast(r.sent ? 'Sent. It should appear in a few seconds.' : 'It couldn’t be sent. Turn reminders off and on again.') })}>Send a test</button>
        <button className="pill" disabled={busy} onClick={() => void run(disconnectPush)}>Turn off here</button>
      </div>
    </div>
  )
}

export default function Settings() {
  const { state, synced, busy } = useApp()
  return (
    <div className="stack">
      <form noValidate onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); saveMe(state, { name: String(f.get('n')).trim(), from: String(f.get('from')).trim() }); toast('Saved') }}>
        <label htmlFor="n">Your name</label>
        <input id="n" name="n" defaultValue={state.me?.name ?? ''} autoComplete="given-name" />
        <label htmlFor="from">Who cheers you on?</label>
        <div className="two"><input id="from" name="from" defaultValue={state.me?.from ?? ''} autoComplete="off" /><button className="pill">Save</button></div>
      </form>
      <div className="line"><b>Colour</b><Colours /></div>
      <small>Reminders on this device</small>
      <Reminders />
      <div className="line"><span><b>Google Classroom</b><small>Last read: {updated(synced)}</small></span><button className="pill" disabled={busy} onClick={() => void refresh()}>{busy ? 'Reading…' : 'Read now'}</button></div>
    </div>
  )
}
