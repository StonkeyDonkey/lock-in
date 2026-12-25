// What the notebook says. {F} is the person who cheers her on: a name kept with her own data, never in this code.
const LINES = [
  'You’ve got this. {F} says so too.', 'I did my curls. Your turn.', '{F} is cheering for you today.', 'Small steps still count.', 'Phone down, pencil up. {F}’s orders.',
  'You don’t have to feel ready to start.', '{F} believes in you. So do I.', 'Open one note. Just one.', '{F} says start with five minutes.', 'See these arms? That’s what practice does.',
  'Hey, {F} wanted me to tell you: you can do it.', 'Hard now, easier on exam day.', 'Drink some water, then lock in. {F}’s advice.', 'Pages don’t turn themselves. I would know.', '{F} is on your team. Me too.',
  'One thing at a time. That’s how it gets done.', 'Flex with me. {F} knows you’re strong.', 'Wrong answers show you what to fix.', '{F} is proud of how hard you work.', 'Lock in now, rest properly later.',
]
const PRAISE = ['That’s how you lock in!', '{F} would be proud.', 'Done. You’re getting stronger.', 'Nice! {F} knew you could.', 'One less. Keep going!', 'Boom. Biceps for your brain.']
const said = (list: string[], n: number, from = '') => { const usable = from ? list : list.filter((x) => !x.includes('{F}')); return usable[n % usable.length].replaceAll('{F}', from) }

export const cheer = (n: number, from?: string) => said(LINES, n, from)
export const praise = (n: number, from?: string) => said(PRAISE, n, from)
