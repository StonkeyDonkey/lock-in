import { useState } from 'react'

import { saveCourse } from '../components/CourseSettings'
import Icon from '../components/Icon'
import { Open } from '../components/Open'
import { Bars, FindVideo, List, Rating, Row } from '../components/Rows'
import { HARDNESS, LEVELS, type CourseView, type Source, type Topic, type View } from '../model'
import { set, topics, useApp, useCourses } from '../store'
import { change, openSheet } from '../ui'
import { Back } from './Home'

const SOURCE: Record<Source, [string, string]> = { notes: ['My notes', 'Each note is a topic, and so is a lesson without notes'], work: ['Practice questions and homework', 'Each set or homework is a topic'], own: ['My own list', 'I write or paste the topics'] }
const count = (n: number, one: string) => (n ? `${n} ${one}${n > 1 ? 's' : ''}` : '')

/** Everything a topic has, as normal rows. */
export function Things({ items, course, none }: { items: View[]; course: CourseView; none?: string }) {
  const { courses } = useCourses(), now = courses.find((c) => c.id === course.id) ?? course, by = new Map(now.items.map((i) => [i.id, i]))
  return <List none={none ?? 'Nothing here yet.'}>{items.map((i) => by.get(i.id)).filter((i) => !!i).map((i) => <Row key={i.id} item={i} course={now} />)}</List>
}
/** Opens the one thing there is, or shows all of them by name. */
export function OpenAny({ items, course, title, className, label, none, children }: { items: View[]; course: CourseView; title: string; className?: string; label?: string; none?: React.ReactNode; children: React.ReactNode }) {
  if (items.length === 1 && items[0].kind !== 'task' && items[0].url) return <Open doc={items[0]} className={className} label={label}>{children}</Open>
  return <button className={className} aria-label={label} onClick={() => openSheet(title, items.length ? <Things items={items} course={course} /> : none ?? <p className="muted">Nothing is saved for this yet.</p>)}>{children}</button>
}

function TopicRow({ t, course, others }: { t: Topic; course: CourseView; others: Topic[] }) {
  const { state } = useApp(), [open, setOpen] = useState(false), all = [...t.notes, ...t.recs, ...t.sets], at = (id: string) => `topic:${course.id}:${id}`, put = (ids: string[], part: object): [string, unknown][] => ids.map((id) => [at(id), { ...state[at(id)], ...part }])
  return (
    <li>
      <div className="row split">
        <OpenAny items={t.notes.length === 1 ? t.notes : all} course={course} title={t.t} className="opens" label={'Open ' + t.t} none={<div className="stack"><p className="muted">No notes or videos are in this topic yet.</p><FindVideo course={course} subject={t.s} title={t.t} topic={t.key} /></div>}>
          <span className="grow"><strong>{t.t}</strong><small>{[HARDNESS[t.hard], t.miss && 'Missed', count(t.notes.length, 'note'), count(t.recs.length, 'video'), count(t.sets.length, 'practice set')].filter(Boolean).join(' · ')}</small></span>
        </OpenAny>
        <button className="round" aria-expanded={open} aria-label={`Rate ${t.t}: ${LEVELS[t.known]}`} onClick={() => setOpen(!open)}><Bars level={t.known} /></button>
      </div>
      {open ? (
        <div className="more">
          {all.length > 1 ? <button className="wide soft" onClick={() => openSheet(t.t, <Things items={all} course={course} />)}>See all {all.length} files and videos</button> : null}
          <Rating ids={t.ids} />
          <FindVideo course={course} subject={t.s} title={t.t} topic={t.key} />
          <form noValidate onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget), name = String(f.get('nm')).trim(), min = Math.round(Number(f.get('min'))), into = String(f.get('into') ?? '')
            change(into ? put(t.ids, { into, alone: false }) : put([t.key], { t: name || undefined, min: min >= 5 ? Math.min(min, 1200) : undefined }), into ? 'Joined' : 'Saved')
            setOpen(false)
          }}>
            <label htmlFor={'nm' + t.key}>Name</label>
            <input id={'nm' + t.key} name="nm" defaultValue={t.t} />
            <label htmlFor={'min' + t.key}>Minutes to study it, if the plan’s guess is wrong</label>
            <input id={'min' + t.key} name="min" type="number" inputMode="numeric" min="5" max="1200" step="5" defaultValue={t.min ?? ''} />
            {others.length ? <><label htmlFor={'into' + t.key}>Join with another topic</label><select id={'into' + t.key} name="into" defaultValue=""><option value="">Keep it separate</option>{others.map((o) => <option key={o.key} value={o.key}>{o.t}</option>)}</select></> : null}
            <button className="wide soft">Save</button>
          </form>
          {t.ids.length > 1 ? <button className="wide text" onClick={() => change(put(t.ids, { alone: true, into: null }), 'Split into separate topics')}>Split into {t.ids.length} topics</button> : null}
          <button className="wide text" onClick={() => change(put(t.ids, { off: true }), 'Removed from topics')}>Remove from topics</button>
        </div>
      ) : null}
    </li>
  )
}

export default function Topics({ id }: { id: string }) {
  const { state } = useApp(), { courses } = useCourses(), c = courses.find((x) => x.id === id), [adding, setAdding] = useState(false), [choosing, setChoosing] = useState(false), [err, setErr] = useState('')
  if (!c) return <main className="narrow"><Back to="" label="Home" /></main>
  const { topics: list, removed, loose } = topics(c), subjects = [...new Set([...c.subjects.filter((s) => list.some((t) => t.s === s)), ...list.map((t) => t.s)])], pick = !c.sourceChosen || choosing
  return (
    <main>
      <Back to={'course/' + id} label={c.name} />
      <h1>Topics</h1>
      <p className="muted lead">{list.length ? `You know ${list.filter((t) => t.known > 1).length} of ${list.length} well.` : 'What you have to know for this course.'}</p>
      <div className="cols">
        <div>
          <h3>Where do they come from?</h3>
          <div className="list">
            {pick ? (Object.keys(SOURCE) as Source[]).map((k) => <button key={k} className="opt" aria-pressed={c.source === k} onClick={() => { saveCourse(id, { source: k }); setChoosing(false) }}><span className="box"><Icon name="check" size={15} /></span><span><strong>{SOURCE[k][0]}</strong><small>{SOURCE[k][1]}</small></span></button>)
              : <div className="row"><span className="grow"><strong>{SOURCE[c.source][0]}</strong><small>{SOURCE[c.source][1]}</small></span><button className="pill" onClick={() => setChoosing(true)}>Change</button></div>}
          </div>
          {adding ? (
            <form className="list gap" noValidate onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget), names = [...new Set(String(f.get('names')).split('\n').map((x) => x.trim().slice(0, 200)).filter(Boolean))].slice(0, 200), s = String(f.get('s') ?? c.subjects[0] ?? '')
              if (!names.length) return setErr('Write at least one topic')
              change(names.map((name, i) => [`topic:${id}:${crypto.randomUUID()}`, { own: true, name, s, at: Date.now() + i }]), names.length > 1 ? names.length + ' topics added' : 'Topic added')
              setAdding(false)
            }}>
              <label htmlFor="names">Topics, one on each line</label>
              <textarea id="names" name="names" rows={6} aria-describedby="te" />
              {c.subjects.length > 1 ? <><label htmlFor="s">Subject</label><select id="s" name="s">{c.subjects.map((x) => <option key={x}>{x}</option>)}</select></> : null}
              <div className="err" id="te" aria-live="polite">{err}</div>
              <button className="wide solid">Add topics</button>
            </form>
          ) : <button className="wide soft gap" onClick={() => { setErr(''); setAdding(true) }}>Write or paste topics</button>}
          {removed.length ? <button className="wide text" onClick={() => set(removed.flatMap((t) => t.ids.map((x): [string, unknown] => [`topic:${id}:${x}`, { ...state[`topic:${id}:${x}`], off: false }])))}>Bring back {removed.length} removed</button> : null}
        </div>
        <div>
          {subjects.map((s) => { const mine = list.filter((t) => t.s === s); return <section key={s}><h3>{subjects.length > 1 ? s + ', ' : ''}{count(mine.length, 'topic')}</h3><List>{mine.map((t) => <TopicRow key={t.key} t={t} course={c} others={mine.filter((o) => o !== t)} />)}</List></section> })}
          {!list.length ? <><h3>No topics yet</h3><List none="Pick another place for them, or write your own." buddy /></> : null}
          {list.length && loose.length ? <><h3>Not in a topic</h3><List>{loose.map((i) => <Row key={i.id} item={i} course={c} />)}</List></> : null}
        </div>
      </div>
    </main>
  )
}
