// Cairo time in Node, the way the server gets it from Utilities.formatDate.
const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const parts = (ms) => Object.fromEntries(f.formatToParts(new Date(ms)).map((p) => [p.type, Number(p.value)]));
const local = (ms) => { const p = parts(ms); return { day: Date.UTC(p.year, p.month - 1, p.day) / 864e5, min: p.hour * 60 + p.minute }; };
module.exports = { local, parts };
