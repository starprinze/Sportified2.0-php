# Visual and accessibility QA harness

Renders the built app in headless Chromium with the Supabase API **mocked at the network layer** (`mock.mjs`),
so every screen shows realistic data without touching any real backend. For each page, width and theme it captures a
full-page screenshot and records: failed loads, console/page errors, horizontal overflow, **clipped content**
(elements cut off by an `overflow:hidden` ancestor), and axe-core WCAG 2.0/2.1 A and AA violations.

```bash
npm run build                 # the harness serves ./dist
cd qa && npm install          # downloads a bundled Chromium (~70 MB)
./qa.sh public                # suites: public | org | admin | newbie
./qa.sh org 375,1280 dark     # widths, themes
./qa.sh org 375 dark "" error # modes: ok | error (500s) | empty (no rows) | slow (6 s latency)
python3 summarize.py ok       # summary of results-*-ok.json
```

Screenshots land in `qa/shots/` (git-ignored). **A human still has to look at them**: the automated checks catch
overflow, clipping, console errors and many accessibility failures, but not whether something looks right.

Limits: mocked data is hand-written (not production-shaped); headless Chromium is not real devices, browsers or assistive
technology; the Supabase edge functions are not exercised.
