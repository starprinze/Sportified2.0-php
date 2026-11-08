#!/usr/bin/env python3
"""
Turn a source-only composer.lock (packages resolved from GitHub clones) into a lean, installable one.

For every locked package, export exactly the locked commit from Composer's local git cache as a zip, and point the
lockfile's `dist` at that file. `composer install --prefer-dist` then extracts only the files (no .git history), which keeps
vendor/ small. Run after resolve-github-packages.py has produced composer.lock.

usage: archive-locked-packages.py <project-dir> [--out /path/to/zips]
       archive-locked-packages.py <project-dir> --strip     # remove the local file:// dist entries (use before committing composer.lock)
"""
import json
import os
import re
import subprocess
import sys

project = sys.argv[1]
out = sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else os.path.expanduser("~/composer-archives")
cache = os.path.expanduser("~/.cache/composer/vcs")
os.makedirs(out, exist_ok=True)
lock_path = os.path.join(project, "composer.lock")
lock = json.load(open(lock_path))
if "--strip" in sys.argv:
    n = 0
    for section in ("packages", "packages-dev"):
        for pkg in lock.get(section, []):
            if str((pkg.get("dist") or {}).get("url", "")).startswith("file://"):
                pkg["dist"] = None
                n += 1
    json.dump(lock, open(lock_path, "w"), indent=4)
    open(lock_path, "a").write("\n")
    print(f"stripped {n} local dist entries")
    sys.exit(0)
missing, done = [], 0
for section in ("packages", "packages-dev"):
    for pkg in lock.get(section, []):
        src = pkg.get("source") or {}
        url, ref = src.get("url", ""), src.get("reference")
        m = re.match(r"https://github\.com/([^/]+)/([^/.]+)", url)
        if not m or not ref:
            missing.append((pkg["name"], "no github source"))
            continue
        mirror = os.path.join(cache, f"https---github.com-{m.group(1)}-{m.group(2)}")
        if not os.path.isdir(mirror):
            mirror = mirror + ".git"
        zip_path = os.path.join(out, pkg["name"].replace("/", "__") + f"-{ref[:12]}.zip")
        if not os.path.exists(zip_path):
            r = subprocess.run(["git", "--git-dir", mirror, "archive", "--format=zip", "-o", zip_path, ref], capture_output=True, text=True)
            if r.returncode != 0:
                missing.append((pkg["name"], r.stderr.strip()[:120]))
                continue
        pkg["dist"] = {"type": "zip", "url": f"file://{zip_path}", "reference": ref}
        done += 1
json.dump(lock, open(lock_path, "w"), indent=4)
open(lock_path, "a").write("\n")
print(f"archived {done} packages into {out}")
for name, why in missing:
    print("  NOT archived:", name, "-", why)
sys.exit(1 if missing else 0)
