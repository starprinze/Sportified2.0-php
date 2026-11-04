#!/bin/bash
# usage: qa/qa.sh <suite: public|org|admin|newbie> [widths=375,768,1280] [themes=dark,light] [only-filter] [mode=ok|error|empty|slow]
# Builds nothing: run `npm run build` first. Serves dist on 127.0.0.1:4173, runs the suite, stops the server.
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(dirname "$HERE")"
cd "$ROOT"
setsid nohup npx vite preview --host 127.0.0.1 --port 4173 --strictPort > /tmp/preview.log 2>&1 &
for i in $(seq 1 20); do curl -s -o /dev/null http://127.0.0.1:4173/ && break; sleep 0.5; done
cd "$HERE" && timeout 270 node run.mjs "$@"
pkill -f "vite.js preview" 2>/dev/null
