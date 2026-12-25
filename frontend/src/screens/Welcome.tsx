import { useState } from 'react'

import Buddy from '../components/Buddy'
import { List, useRow } from '../components/Rows'
import { Colours, Reminders, saveMe } from '../components/Settings'
import { isLate, webLink } from '../model'
import { set, useApp, useCourses } from '../store'

/** This device hasn't opened the private link yet, or the link was replaced. */
export function NoKey({ replaced }: { replaced?: boolean }) {
  const [err, setErr] = useState('')
  return (
    <main className="narrow center">
      <Buddy size={132} />
      <h1>Lock-in</h1>
      <p className="muted">{replaced ? 'This link was replaced by a newer one. Open the new link on this device.' : 'Open your private link once on this device, and it stays signed in.'}</p>
      <form className="list" noValidate onSubmit={(e) => {
        e.preventDefault()
        const url = webLink(String(new FormData(e.currentTarget).get('l'))), key = /#key=([\w-]{20,200})$/.exec(url)?.[1]
        if (!key) return setErr('That isn’t the private link. It ends in #key= and a long code.')
        location.hash = 'key=' + key; location.reload()
      }}>
        <label htmlFor="l">Or paste it here</label>
        <input id="l" name="l" type="url" placeholder="https://" aria-describedby="le" autoComplete="off" />
        <div className="err" id="le" aria-live="polite">{err}</div>
        <button className="wide solid">Open</button>
      </form>
    </main>
  )
}

/** The first time: her name, her colour, and ticking what she already did. */
export function Welcome() {
  const { state } = useApp(), { items } = useCourses(), row = useRow(), now = Date.now()
  // The list is taken once, so a ticked one stays in sight instead of jumping away.
  const [late] = useState(() => items.filter((i) => i.kind === 'task' && isLate(i, now)).map((i) => i.id)), list = items.filter((i) => late.includes(i.id)), left = list.filter((i) => !i.done)
  return (
    <main className="narrow">
      <div className="head"><h1>Welcome</h1><Buddy size={84} happy /></div>
      <form id="hello" className="list" noValidate onSubmit={(e) => { e.preventDefault(); saveMe(state, { name: String(new FormData(e.currentTarget).get('n')).trim(), started: Date.now() }) }}>
        <label htmlFor="n">What should the app call you?</label>
        <input id="n" name="n" autoComplete="given-name" />
        <div className="line"><b>Your colour</b><Colours /></div>
      </form>
      <h3>Reminders</h3>
      <Reminders />
      {list.length ? <>
        <div className="dayhead"><h3>Which of these did you already do?</h3>{left.length > 1 ? <button className="pill" onClick={() => set(left.map((i) => ['done:' + i.id, true]))}>All of them</button> : null}</div>
        <List>{list.map(row)}</List>
      </> : null}
      <button className="wide solid gap" form="hello">Start</button>
    </main>
  )
}
