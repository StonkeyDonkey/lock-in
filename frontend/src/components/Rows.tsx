// The rows every screen is made of.
import { useState, type ReactNode } from 'react'

import { lineOf, clock, dayOf, HARDNESS, isLate, isSitting, knownOf, LEVELS, near, ratedAs, tone, videoSearch, webLink, type CourseView, type Doc, type View } from '../model'
import { set, topics, useCourses } from '../store'
import { praise } from '../cheer'
import { change, openSheet } from '../ui'
import Buddy from './Buddy'
import Icon, { type IconName } from './Icon'
import ItemSheet from './ItemSheet'
import { CopyButton, copyText, Open } from './Open'

export const today = () => dayOf(Date.now())
export const Tile = ({ s, icon }: { s: string; icon: IconName }) => <span className={'tile ' + tone(s)}><Icon name={icon} /></span>
export const Chev = () => <span className="muted"><Icon name="next" size={20} /></span>
export function List({ children, none, buddy }: { children?: ReactNode[]; none?: string; buddy?: boolean }) {
  return children?.length ? <ul className="list">{children}</ul> : <div className="list empty">{buddy ? <Buddy size={84} happy /> : null}{none}</div>
}
export function Tick({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return <button className="tick" aria-pressed={on} aria-label={label} onClick={onClick}><span className="box"><Icon name="check" size={17} /></span></button>
}
export const Bars = ({ level }: { level: number }) => <span className="bars">{[1, 2, 3].map((b) => <i key={b} className={level >= b ? 'f' : ''} />)}</span>
export function Choice<T extends string | number>({ options, value, onPick, label, className = 'rate' }: { options: readonly (readonly [T, string])[]; value: T | undefined; onPick: (v: T) => void; label: string; className?: string }) {
  return <div className={className} role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{l}</button>)}</div>
}

/** How well she knows it and how hard it is. `ids` is every id the rating is saved under. */
export function Rating({ ids }: { ids: string[] }) {
  const { state } = useCourses(), put = (prefix: string, v: number) => set(ids.map((id) => [prefix + id, v]))
  return (
    <>
      <small>How well do you know it?</small>
      <Choice label="How well do you know it?" options={LEVELS.map((l, i) => [i, l] as const)} value={knownOf(state, ids)} onPick={(v) => put('known:', v)} />
      <small>How hard is it?</small>
      <Choice label="How hard is it?" className="rate three" options={[1, 2, 3].map((x) => [x, HARDNESS[x]] as const)} value={knownOf(state, ids, 'hard:')} onPick={(v) => put('hard:', v)} />
    </>
  )
}

/** Search words to copy, YouTube, and good channels. `save` keeps a video she liked. */
export function FindVideo({ course, subject, title, topic }: { course: CourseView; subject: string; title: string; topic?: string }) {
  const f = videoSearch(course, subject, title), away = { target: '_blank', rel: 'noopener' }, [saving, setSaving] = useState(false), [err, setErr] = useState('')
  return (
    <>
      <small>Find a video that explains it</small>
      <div className="find"><span className="grow">{f.words}</span><button className="pill" onClick={() => void copyText(f.words)}>Copy</button></div>
      <a className="wide solid" href={f.all} {...away}>Search YouTube</a>
      {f.channels.length ? <><small>Or look inside a good channel</small><div className="chan">{f.channels.map((c) => <a key={c.url} className="pill" href={c.url} {...away}>{c.t}</a>)}</div></> : null}
      {saving ? (
        <form noValidate onSubmit={(e) => {
          e.preventDefault()
          const url = webLink(String(new FormData(e.currentTarget).get('v')))
          if (!url) return setErr('Paste a full link, starting with https://')
          change([['own:' + crypto.randomUUID(), { c: course.id, kind: 'rec', t: title, s: subject, at: Date.now(), url, via: /youtu/.test(url) ? 'youtube' : 'link', topic }]], 'Video saved in Recordings')
          setSaving(false)
        }}>
          <label htmlFor="v">Link to the video</label>
          <input id="v" name="v" type="url" placeholder="https://" aria-describedby="ve" />
          <div className="err" id="ve" aria-live="polite">{err}</div>
          <button className="wide soft">Save video</button>
        </form>
      ) : <button className="wide text" onClick={() => { setErr(''); setSaving(true) }}>Save a video I liked</button>}
    </>
  )
}

const more = (item: View, course: CourseView) => <button className="round" aria-label={'More for ' + item.t} onClick={() => openSheet(item.t, <ItemSheet id={item.id} course={course.id} />)}><Icon name="more" /></button>
type RowProps = { item: View; course: CourseView; /** says which course, in lists that mix them */ mixed?: boolean }
const facts = (...x: (string | false | undefined)[]) => x.filter(Boolean).join(' · ')
/** Inside Combined Science the subject says enough; anywhere else the course does. */
const place = (item: View, course: CourseView, mixed?: boolean) => { const subject = course.subjects.length > 1 ? item.s : ''; return mixed && (!subject || subject === 'General') ? course.name : subject }

function NoteRow({ item, course, mixed }: RowProps) {
  const { state } = useCourses(), [open, setOpen] = useState(false), ids = ratedAs(item, topics(course).topics), level = knownOf(state, ids)
  return (
    <li>
      <div className="row split">
        <Open doc={item} className="opens" label={'Open ' + item.t}><Tile s={item.s} icon="note" /><span className="grow"><strong>{item.t}</strong><small>{facts(place(item, course, mixed), near(dayOf(item.at), today()), LEVELS[level])}</small></span></Open>
        <CopyButton doc={item} />
        <button className="round" aria-expanded={open} aria-label={`Rate ${item.t}: ${LEVELS[level]}`} onClick={() => setOpen(!open)}><Bars level={level} /></button>
      </div>
      {open ? <div className="more"><Rating ids={ids} /><FindVideo course={course} subject={item.s} title={item.t} topic={ids[0]} />
        <button className="wide soft" onClick={() => openSheet(item.t, <ItemSheet id={item.id} course={course.id} />)}>Rename, move or hide</button></div> : null}
    </li>
  )
}
const VIA: Record<string, string> = { zoom: 'Zoom', youtube: 'YouTube', live: 'Live class', none: 'Nothing attached', video: 'Video' }
function RecordingRow({ item, course, mixed }: RowProps) {
  return (
    <li className={'row split ' + (item.done ? 'on' : '')}>
      <Open doc={item} className="opens" label={'Play ' + item.t}><Tile s={item.s} icon="play" /><span className="grow keep"><strong>{item.t}</strong><small>{facts(lineOf(item.text), place(item, course, mixed), near(dayOf(item.at), today()), VIA[item.via ?? ''])}</small></span></Open>
      <Tick on={item.done} label={item.t + ': watched'} onClick={() => set([['done:' + item.id, !item.done]])} />
      {more(item, course)}
    </li>
  )
}
function QuestionRow({ item, course, mixed }: RowProps) {
  return (
    <li className="row split">
      <Open doc={item} className="opens" label={'Open ' + item.t}><Tile s={item.s} icon={item.dl ? 'question' : 'link'} /><span className="grow"><strong>{item.t}</strong><small>{facts(place(item, course, mixed), item.own ? 'Added by you' : near(dayOf(item.at), today()))}</small></span></Open>
      <CopyButton doc={item} />
      {more(item, course)}
    </li>
  )
}
function NewsRow({ item, course, mixed }: RowProps) {
  return (
    <li className="row split">
      <button className="opens" onClick={() => openSheet(item.t, <ItemSheet id={item.id} course={course.id} />)}><Tile s={item.s} icon="chat" /><span className="grow"><strong>{item.t}</strong><small>{facts(place(item, course, mixed), near(dayOf(item.at), today()))}</small></span></button>
    </li>
  )
}
/** What each file of a homework is called on its button. */
function fileNames(files: Doc[]): string[] {
  const answers = files.filter((f) => f.a).length, rest = files.length - answers
  return files.map((f) => (f.via === 'live' || f.via === 'zoom' ? f.t : f.a && answers === 1 ? 'Answers' : !f.a && rest === 1 && f.dl ? 'Questions' : f.t))
}
export function TaskRow({ item, course, mixed }: RowProps) {
  const late = isLate(item, Date.now()), files: Doc[] = item.files?.length ? item.files.map((f) => ({ ...f, text: item.text, post: item.post })) : item.url ? [{ ...item, t: 'Open link' }] : [], names = fileNames(files)
  const { state } = useCourses(), time = item.due ? clock(item.due) : '', hand = !item.done && item.id.startsWith('w:') && !!item.post // only Classroom assignments have a place to upload
  return (
    <li className={'row task ' + (item.done ? 'on' : '')}>
      <Tick on={item.done} label={item.t + ': done'} onClick={() => (item.done ? set([['done:' + item.id, false]]) : change([['done:' + item.id, true]], praise(Math.floor(Math.random() * 100), state.me?.from)))} />
      <div className="grow">
        <strong>{item.t}</strong>
        <small>{facts(place(item, course, mixed), item.type ?? 'Homework', !!time && time !== '11:59 PM' && (isSitting(item) ? 'at ' : 'by ') + time)}</small>
        {item.moved ? <small className="moved">Your teacher changed this date</small> : null}
        {files.length || hand ? <div className="files">{files.map((f, i) => <Open key={f.id} doc={f} className="pill" label={`${item.t}: ${names[i]}`}>{state['mine:' + f.id] ? <Icon name="pencil" size={15} /> : null}{names[i]}</Open>)}{hand ? <a className="pill" href={item.post} target="_blank" rel="noopener" aria-label={`Hand in ${item.t} in Google Classroom`}><Icon name="upload" size={15} />Hand in</a> : null}</div> : null}
      </div>
      {item.done ? null : item.due ? <span className={'pill date ' + (late ? 'warn' : '')}>{near(dayOf(item.due), today())}</span>
        : <button className="pill date" onClick={() => openSheet(item.t, <ItemSheet id={item.id} course={course.id} edit />)}>Add date</button>}
      {more(item, course)}
    </li>
  )
}
const ROWS = { note: NoteRow, rec: RecordingRow, q: QuestionRow, task: TaskRow, news: NewsRow }
export function Row(props: RowProps) { const R = ROWS[props.item.kind]; return <R {...props} /> }
/** Rows from different courses. */
export function useRow() {
  const { courses } = useCourses(), by = new Map(courses.map((c) => [c.id, c]))
  return (item: View) => <Row key={item.id} item={item} course={by.get(item.c)!} mixed={courses.filter((c) => !c.old).length > 1} />
}
