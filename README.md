# Lock-in

One student's Google Classroom, sorted by course: notes, recordings, homework, questions and messages, with reminders and an exam plan.

- `frontend/`: the app (React, installable, works offline), published on GitHub Pages.
- `backend/`: Google Apps Script attached to a private Google Sheet in the student's own account. It reads Classroom (view only), keeps her ticks and plan, and sends reminders.

No personal data is in this repository. The app opens only with a private link, made in the Sheet with Lock-in > New private link.

Tests: `npm test`. Try it with made-up classes: `node backend/tests/mockServer.js`, then `VITE_API_URL=http://localhost:8790 npm run dev` in `frontend/`.
