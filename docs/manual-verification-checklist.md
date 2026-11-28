# Manual verification checklist (real browser, deployed environment)

Tick each item; record failures. Automated tests do not replace this.

**Public:** home loads, no console errors · /events lists a public event, draft events are absent · event page, bracket, standings render · refresh on a deep link works · light/dark/system themes · 375 px width has no horizontal scroll.
**Accounts:** register, verify e-mail, sign in, sign out · wrong password message · password reset e-mail arrives and works · rate limit message after repeated bad logins.
**Organiser:** create sport/season/event · register teams (duplicate warning appears for similar names) · add players · generate fixtures · start match, update score (match does NOT finish) · Finish match explicitly · correct a result · standings update · cancel a match.
**Predictions:** signed out sees sign-in prompt · predict once · cannot edit after kick-off · +10 awarded on correct result · correction reverses/re-awards · per-event leaderboard only.
**Notifications:** follow event, receive result announcement · unread count, mark read · preferences (e-mail opt-in) · queue worker sends mail.
**Media/streams:** upload image and video (Cloudinary) · caption, delete · add YouTube link, set status, disable · stale-edit conflict message.
**Exports:** CSV and PDF download for an event · a viewer cannot export · another organisation's event returns not found.
**Isolation:** organiser of org A cannot open org B URLs · suspended member loses access.
**Super Admin:** platform overview, organisations, users, applications · distinct from Org Admin navigation.
**Headers:** response headers include nosniff, CSP; `/config.js` is `no-store`.
