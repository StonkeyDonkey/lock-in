import { useEffect } from 'react'

import Buddy from './components/Buddy'
import Icon, { type IconName } from './components/Icon'
import { COLOURS } from './components/Settings'
import Sheet from './components/Sheet'
import { connectPush } from './push'
import Calendar from './screens/Calendar'
import Course from './screens/Course'
import Home, { OldClasses } from './screens/Home'
import Parent from './screens/Parent'
import Plan from './screens/Plan'
import Todo from './screens/Todo'
import Topics from './screens/Topics'
import { NoKey, Welcome } from './screens/Welcome'
import { useApp } from './store'
import { closeSheet, go, hideToast, useUi } from './ui'

const TABS: [route: string, icon: IconName, label: string][] = [['', 'home', 'Home'], ['todo', 'todo', 'To do'], ['cal', 'cal', 'Calendar'], ['plan', 'plan', 'Exam plan']]

export default function App() {
  const { ready, key, problem, state, synced, parent } = useApp(), { route, sheet, toast } = useUi(), [page, id, section] = route.split('/'), colour: string = state.me?.colour ?? 'purple'
  useEffect(() => {
    document.documentElement.dataset.colour = colour
    localStorage.setItem('lockin.colour', colour) // so the next start has it before the first paint
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || COLOURS[0][2]
  }, [colour])
  useEffect(() => {
    if (!key) return
    connectPush().catch(() => { /* it tries again at the next start */ })
    const open = (e: MessageEvent) => { const to = typeof e.data?.open === 'string' ? e.data.open.split('#')[1] : undefined; if (to !== undefined) go(to) }
    navigator.serviceWorker?.addEventListener('message', open)
    return () => navigator.serviceWorker?.removeEventListener('message', open)
  }, [key])

  if (!key || (problem === 'signed_out' && !synced)) return <NoKey replaced={!!key} />
  if (!ready) return <main className="narrow center"><Buddy size={132} /><p className="muted" role="status">Getting your classes…</p></main>
  if (!synced && problem) return <main className="narrow center"><Buddy size={132} /><p className="muted" role="status">{problem === 'offline' ? 'The first time needs internet. It opens by itself when you’re back online.' : 'The server isn’t answering. Try again in a few minutes.'}</p></main>
  const overlay = <>
    {sheet ? <Sheet key={sheet.title} title={sheet.title} onClose={closeSheet}>{sheet.body}</Sheet> : null}
    <div className="toasts" role="status">{toast ? <div className="toast" key={toast.id}><span>{toast.text}</span>{toast.undo ? <button onClick={toast.undo}>Undo</button> : <button aria-label="Close" onClick={hideToast}><Icon name="close" size={18} /></button>}</div> : null}</div>
  </>
  const replaced = problem === 'signed_out' ? <p className="note bar" role="status">This private link was replaced. Open the new one on this device to keep it up to date.</p> : null
  if (parent) return <>{replaced}<Parent />{overlay}</>
  if (!state.me?.started) return <><Welcome />{overlay}</>
  const inPlan = page === 'plan', tab = TABS.some(([r]) => r === page) ? page : ''
  return (
    <>
      <nav className="tabs" aria-label="Main">
        <div className="brand"><Buddy size={38} />Lock-in</div>
        {TABS.map(([r, icon, label]) => <button key={r} aria-current={tab === r ? 'page' : undefined} onClick={() => go(r)}><Icon name={icon} size={24} />{label}</button>)}
      </nav>
      {replaced}
      {page === 'todo' ? <Todo /> : page === 'cal' ? <Calendar /> : inPlan ? <Plan /> : page === 'old' ? <OldClasses /> : page === 'course' ? <Course key={id} id={id} section={section} /> : page === 'topics' ? <Topics key={id} id={id} /> : <Home />}
      {overlay}
    </>
  )
}
