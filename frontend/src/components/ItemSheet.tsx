// The menu of one item: its message and files, then rename, move, date, topic and hide.
import { useState } from 'react'

import { dayOf, dueAt, iso, setFor, type Kind, type View } from '../model'
import { getApp, topics, useCourses } from '../store'
import { change, closeSheet, openSheet } from '../ui'
import Icon from './Icon'
import { CopyButton, Message, Open } from './Open'

export const SECTIONS: [Kind, string][] = [['note', 'Notes'], ['rec', 'Recordings'], ['task', 'To do'], ['q', 'Questions'], ['news', 'Messages']]
export const timeOf = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }

export default function ItemSheet({ id, course, edit }: { id: string; course: string; edit?: boolean }) {
  const { courses } = useCourses(), c = courses.find((x) => x.id === course), item = c?.items.find((x) => x.id === id), [editing, setEditing] = useState(!!edit)
  if (!c || !item) return <p className="muted">This isn’t here anymore.</p>
  const hide = () => {
    if (item.own) change([[item.id, null]], 'Deleted')
    else change([['edit:' + item.id, { ...editOf(item), hide: true }]], 'Hidden. You can bring it back in the course settings.')
    closeSheet()
  }
  return (
    <div className="stack">
      {item.text ? <Message text={item.text} /> : null}
      {item.files?.length ? <ul className="list flat">{item.files.map((f) => <li key={f.id} className="row split"><Open doc={{ ...f, post: item.post, text: item.text }} className="opens"><Icon name={f.dl ? 'note' : 'link'} /><span className="grow"><strong>{f.t}</strong>{f.a ? <small>Answers</small> : null}</span></Open><CopyButton doc={f} /></li>)}</ul> : null}
      {editing ? <EditForm item={item} /> : <button className="wide soft" onClick={() => setEditing(true)}>{item.kind === 'task' ? 'Change name, date or place' : 'Rename or move'}</button>}
      {item.post ? <a className="wide soft" href={item.post} target="_blank" rel="noopener">Open in Classroom</a> : null}
      <button className="wide text" onClick={hide}>{item.own ? 'Delete' : 'Hide from the app'}</button>
    </div>
  )
}
/** What she changed before. Only her changes are saved, so a teacher's later correction still comes through. */
const editOf = (item: View) => (setFor(getApp().state, 'edit:', item) ?? {}) as Record<string, unknown>

function EditForm({ item }: { item: View }) {
  const { courses } = useCourses(), c = courses.find((x) => x.id === item.c)!, [kind, setKind] = useState<Kind>(item.kind), [s, setS] = useState(item.s)
  const list = topics(c).topics, inTopic = list.find((t) => [...t.recs, ...t.sets, ...t.notes].some((x) => x.id === item.id)), isTopic = list.some((t) => t.ids.includes(item.id))
  const subjects = [...new Set([...c.subjects, item.s, ...(c.subjects.length > 1 ? ['General'] : [])])].filter(Boolean)
  const [date, setDate] = useState(item.due ? iso(dayOf(item.due)) : ''), [time, setTime] = useState(item.due ? timeOf(item.due) : '23:59')
  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault()
      const f = new FormData(e.currentTarget), t = String(f.get('t')).trim() || item.t, topic = f.get('topic'), due = date ? dueAt(date, time) : null
      const edits: [string, unknown][] = [['edit:' + item.id, { ...editOf(item), ...(t !== item.t && { t }), ...(kind !== item.kind && { kind }), ...(s !== item.s && { s }), ...(topic !== null && topic !== (inTopic?.key ?? '') && { topic }) }]]
      if (kind === 'task' && due !== (item.due ?? null)) edits.push(['date:' + item.id, { due, was: item.theirs }])
      else if (item.moved) edits.push(['date:' + item.id, null]) // she has seen the teacher's new date
      change(edits, 'Saved'); closeSheet()
    }}>
      <label htmlFor="t">Name</label>
      <input id="t" name="t" defaultValue={item.t} />
      <label htmlFor="k">Section</label>
      <select id="k" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{SECTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      {subjects.length > 1 ? <><label htmlFor="s">Subject</label><select id="s" value={s} onChange={(e) => setS(e.target.value)}>{subjects.map((x) => <option key={x}>{x}</option>)}</select></> : null}
      {kind === 'task' ? <><label htmlFor="d">Due</label><div className="two"><input id="d" type="date" value={date} onChange={(e) => setDate(e.target.value)} /><input type="time" aria-label="Time" value={time} onChange={(e) => setTime(e.target.value)} />{date ? <button type="button" className="pill" onClick={() => setDate('')}>Clear</button> : null}</div></> : null}
      {!isTopic && kind !== 'task' && kind !== 'news' && list.length ? <><label htmlFor="topic">Topic</label><select id="topic" name="topic" defaultValue={inTopic?.key ?? ''}><option value="">Not in a topic</option>{list.map((x) => <option key={x.key} value={x.key}>{x.t}</option>)}</select></> : null}
      <button className="wide solid">Save</button>
    </form>
  )
}
export const openItem = (item: View) => openSheet(item.t, <ItemSheet id={item.id} course={item.c} />)
