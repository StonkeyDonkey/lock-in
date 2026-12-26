// The real server on fake Google services with invented classes, to try the app without real data.
//   node backend/tests/mockServer.js     then open one of the links it prints
const http = require('node:http');
const { createContext } = require('./fakeAppsScript');
const gs = createContext(), DAY = 864e5, now = Date.now();
const iso = (d) => new Date(now - d * DAY).toISOString();
const drive = (id, title) => ({ driveFile: { driveFile: { id, title, alternateLink: 'https://drive.google.com/file/d/' + id + '/view' } } });
const base = (c, id, title, days, more) => ({ id, title, creationTime: iso(days), creatorUserId: 'T1', alternateLink: `https://classroom.google.com/c/${c}/m/${id}`, ...more });
const due = (days, hours = 21, minutes = 59) => { const d = new Date(now + days * DAY); return { dueDate: { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }, dueTime: { hours, minutes } }; };
const zoom = (n) => `Here is the recording of our class.\nhttps://us02web.zoom.us/rec/share/example${n}?startTime=1\nPasscode: exAmple${n}!`;
const topics = [{ topicId: 'b', name: 'Biology notes' }, { topicId: 'br', name: 'Biology recordings' }, { topicId: 'c', name: 'Chemistry notes' }, { topicId: 'cr', name: 'Chemistry recordings' }, { topicId: 'p', name: 'Physics' }, { topicId: 'h', name: 'Homework' }];
const sci = {
  id: '101', name: 'Combined Science (group 7)', creationTime: iso(90), alternateLink: 'https://classroom.google.com/c/101', topics,
  materials: [
    base(101, 'm1', 'Animal nutrition', 1, { topicId: 'b', materials: [drive('n1', 'Animal nutrition.pdf')] }),
    base(101, 'm2', 'Energy', 4, { topicId: 'p', materials: [drive('v1', 'Energy lesson.mp4'), drive('n2', 'Energy, part 1 (handwritten).pdf'), drive('n3', 'Energy, part 2 (handwritten).pdf')] }),
    base(101, 'm3', 'Bio class', 1, { topicId: 'br', description: zoom(1) }), base(101, 'm4', 'Class 6', 6, { topicId: 'cr', description: zoom(2) }),
    base(101, 'm5', 'Plant nutrition', 7, { topicId: 'b', materials: [drive('n4', 'IMG_2041.pdf')] }), base(101, 'm6', 'Session 5: Pressure', 6, { topicId: 'p', materials: [drive('v2', 'Session 5.mp4')] }),
    base(101, 'm7', 'Pressure (handwritten)', 5, { topicId: 'p', materials: [drive('n5', 'Pressure.pdf')] }), base(101, 'm8', 'Acids, bases and salts', 12, { topicId: 'c', materials: [drive('n6', 'Acids bases salts.pdf')] }),
    base(101, 'm9', 'Movement in and out of cells', 21, { topicId: 'b', materials: [drive('n7', 'Movement.pdf')] }), base(101, 'm10', 'Bonding', 20, { topicId: 'c', materials: [drive('n8', 'Bonding notes with a very long file name that goes on and on.pdf')] }),
    base(101, 'm11', 'Biology past papers 2019 to 2024', 9, { topicId: 'b', materials: [{ link: { url: 'https://example.com/past-papers', title: 'Past papers' } }] }), base(101, 'm12', 'Recording of class 3', 14, { topicId: 'cr' }),
    base(101, 'm13', 'Osmosis explained', 20, { topicId: 'b', materials: [{ youtubeVideo: { id: 'example', title: 'Osmosis' } }] }),
  ],
  work: [
    base(101, 'w1', 'Hw 5', 2, { topicId: 'h', ...due(1), materials: [drive('q1', 'Hw 5.pdf'), drive('a1', 'Hw 5 mark scheme.pdf')] }), base(101, 'w2', 'Physics classwork 5', 6),
    base(101, 'w3', 'Chemistry classwork 6', 6, { ...due(3, 10, 0), materials: [drive('q2', 'Chem CW6.pdf')] }), base(101, 'w4', 'Biology classwork <b>4</b>', 14, { ...due(-6), materials: [drive('q3', 'Bio.pdf')] }),
    base(101, 'w5', 'Quiz 1', 13, due(-12)), base(101, 'w6', 'Hw 4', 13, due(-9)), base(101, 'w7', 'Hw 6', 0, { topicId: 'h', ...due(5) }),
  ],
  submissions: [{ courseWorkId: 'w5', state: 'TURNED_IN' }],
  announcements: [{ id: 'a1', text: 'No class on Thursday.\nWe will make it up on Saturday at 5: https://us02web.zoom.us/j/123', creationTime: iso(1), alternateLink: 'https://classroom.google.com/c/101/p/a1', creatorUserId: 'T1' }],
};
const eng = { id: '102', name: 'English ESL', creationTime: iso(60), alternateLink: 'https://classroom.google.com/c/102', topics: [], announcements: [], submissions: [],
  materials: [base(102, 'e1', 'Useful phrases', 9, { materials: [drive('en1', 'Useful phrases.pdf')] })],
  work: [base(102, 'e2', 'Summary writing practice', 3, { ...due(2), materials: [drive('eq1', 'Summary.pdf')] }), base(102, 'e3', 'Email practice', 8, { ...due(-1), materials: [drive('eq2', 'Email.pdf')] })] };
const bio = { id: '103', name: 'A-level Biology', creationTime: iso(3), alternateLink: 'https://classroom.google.com/c/103' };
const old = { id: '104', name: 'Chemistry (last year)', creationTime: iso(400), alternateLink: 'https://classroom.google.com/c/104', materials: [base(104, 'o1', 'Atoms', 200, { materials: [drive('on1', 'Atoms.pdf')] })] };
gs._classes = [sci, eng, bio, old];
gs.turnOn(); gs.newLink();
gs.console.log = console.log;
console.log('Her link: #key=' + gs._alert.split('#key=')[1]);
gs.newParentLink();
console.log('Parent link: #key=' + gs._alert.split('#key=')[1]);
let paused = false;
http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.url === '/pause') { paused = !paused; return res.end(paused ? 'paused' : 'running'); } // acts as if there were no internet
  if (req.url === '/state') return res.end(JSON.stringify(gs._sheets.State.getDataRange().getValues().map((r) => r[0] + ' ' + r[2])));
  if (req.method !== 'POST') return res.end('mock ok');
  if (paused) return req.socket.destroy();
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => { delete gs._cache.reading; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(gs.post(body))); });
}).listen(8790, () => console.log('Mock server on http://localhost:8790'));
