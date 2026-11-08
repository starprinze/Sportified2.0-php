#!/usr/bin/env python3
"""
Resolve a Composer project's dependency tree from GitHub when Packagist is unreachable.

Composer normally finds packages through repo.packagist.org. Where that host is blocked but github.com is allowed, this
script adds a `vcs` repository (with `no-api`, so Composer clones with git and never calls the rate-limited GitHub API) for
every package Composer reports as "could not be found", then re-runs `composer update --no-install` until the whole tree
resolves and composer.lock is written. It is a bootstrap tool: with Packagist reachable, delete the `repositories` block
from composer.json and run `composer update` normally.

usage: resolve-github-packages.py <project-dir> [--max-seconds 250]
"""
import json
import os
import re
import subprocess
import sys
import time

PROJECT = sys.argv[1] if len(sys.argv) > 1 else "backend"
MAX_SECONDS = int(sys.argv[sys.argv.index("--max-seconds") + 1]) if "--max-seconds" in sys.argv else 250
STARTED = time.time()

# Composer package name -> GitHub "owner/repo" where they differ from the package name.
KNOWN = {
    "psr/log": "php-fig/log", "psr/container": "php-fig/container", "psr/clock": "php-fig/clock",
    "psr/event-dispatcher": "php-fig/event-dispatcher", "psr/http-message": "php-fig/http-message",
    "psr/http-factory": "php-fig/http-factory", "psr/http-client": "php-fig/http-client",
    "psr/simple-cache": "php-fig/simple-cache", "psr/cache": "php-fig/cache", "psr/link": "php-fig/link",
    "nesbot/carbon": "CarbonPHP/carbon", "carbonphp/carbon-doctrine-types": "CarbonPHP/carbon-doctrine-types",
    "egulias/email-validator": "egulias/EmailValidator", "phpoption/phpoption": "schmittjoh/php-option",
    "guzzlehttp/guzzle": "guzzle/guzzle", "guzzlehttp/promises": "guzzle/promises", "guzzlehttp/psr7": "guzzle/psr7",
    "guzzlehttp/uri-template": "guzzle/uri-template", "psy/psysh": "bobthecow/psysh",
    "brianium/paratest": "paratestphp/paratest", "phpunit/phpunit": "sebastianbergmann/phpunit",
    "phpunit/php-code-coverage": "sebastianbergmann/php-code-coverage", "phpunit/php-file-iterator": "sebastianbergmann/php-file-iterator",
    "phpunit/php-invoker": "sebastianbergmann/php-invoker", "phpunit/php-text-template": "sebastianbergmann/php-text-template",
    "phpunit/php-timer": "sebastianbergmann/php-timer", "ramsey/collection": "ramsey/collection",
    "league/commonmark": "thephpleague/commonmark", "league/config": "thephpleague/config",
    "league/flysystem": "thephpleague/flysystem", "league/flysystem-local": "thephpleague/flysystem-local",
    "league/mime-type-detection": "thephpleague/mime-type-detection", "league/uri": "thephpleague/uri",
    "league/uri-interfaces": "thephpleague/uri-interfaces", "league/uri-components": "thephpleague/uri-components",
    "league/csv": "thephpleague/csv", "league/flysystem-aws-s3-v3": "thephpleague/flysystem-aws-s3-v3",
    "mtdowling/jmespath.php": "jmespath/jmespath.php", "pestphp/pest": "pestphp/pest",
    "phpstan/phpstan": "phpstan/phpstan", "doctrine/deprecations": "doctrine/deprecations",
    "theseer/tokenizer": "theseer/tokenizer", "phar-io/version": "phar-io/version", "phar-io/manifest": "phar-io/manifest",
    "hamcrest/hamcrest-php": "hamcrest/hamcrest-php", "symfony/deprecation-contracts": "symfony/deprecation-contracts",
    "vlucas/phpdotenv": "vlucas/phpdotenv", "voku/portable-ascii": "voku/portable-ascii",
}
SUBMISSIONS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "github-package-map.json")
if os.path.exists(SUBMISSIONS):
    KNOWN.update(json.load(open(SUBMISSIONS)))  # manual overrides, committed alongside the script


def candidates(pkg):
    vendor, name = pkg.split("/", 1)
    out = []
    if pkg in KNOWN:
        out.append(KNOWN[pkg])
    out += [pkg, f"{vendor}/{name.replace('-', '')}", f"{vendor}/{name.replace('-', '_')}"]
    if vendor == "sebastian":
        out.append(f"sebastianbergmann/{name}")
    if vendor == "league":
        out.append(f"thephpleague/{name}")
    seen, uniq = set(), []
    for c in out:
        if c.lower() not in seen:
            seen.add(c.lower())
            uniq.append(c)
    return uniq


def exists(url):
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0")
    return subprocess.run(["git", "ls-remote", "-q", "--exit-code", url, "HEAD"], env=env, capture_output=True, timeout=60).returncode == 0


def load():
    return json.load(open(os.path.join(PROJECT, "composer.json")))


def save(c):
    with open(os.path.join(PROJECT, "composer.json"), "w") as f:
        json.dump(c, f, indent=4)
        f.write("\n")


def missing_from(log):
    names = set()
    for m in re.finditer(r"requires?\s+([a-z0-9_.\-]+/[a-z0-9_.\-]+)(?:\s[^\n>]*?)?(?:,\s*it|\s*->)\s*(?:could not be found|it could not be found)", log):
        names.add(m.group(1))
    for m in re.finditer(r"requires\s+([a-z0-9_.\-]+/[a-z0-9_.\-]+),\s+it could not be found", log):
        names.add(m.group(1))
    return names



def latest_tag(url):
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0")
    out = subprocess.run(["git", "ls-remote", "--tags", "--refs", url], env=env, capture_output=True, text=True, timeout=90).stdout
    tags = []
    for line in out.splitlines():
        t = line.split("refs/tags/")[-1]
        m = re.fullmatch(r"v?(\d+)\.(\d+)(?:\.(\d+))?", t)
        if m:
            tags.append((tuple(int(x or 0) for x in m.groups()), t))
    return max(tags)[1] if tags else None


def raw_composer(cand, ref):
    import urllib.request
    try:
        with urllib.request.urlopen(f"https://raw.githubusercontent.com/{cand}/{ref}/composer.json", timeout=30) as r:
            return json.load(r)
    except Exception:
        return None


def discover(c, extra_roots):
    """Breadth-first walk of `require` through the latest stable tag of every package, adding vcs repositories."""
    from concurrent.futures import ThreadPoolExecutor
    repos = c.setdefault("repositories", [])
    known = {r.get("url", "").lower(): r for r in repos if isinstance(r, dict) and r.get("url")}
    skip = lambda n: "/" not in n  # platform requirements (php, ext-*, lib-*) have no vendor
    queue = {n for n in list(c.get("require", {})) + list(c.get("require-dev", {})) + extra_roots if not skip(n)}
    done, replaced, failed = set(), set(), {}

    def resolve(pkg):
        for cand in candidates(pkg):
            url = f"https://github.com/{cand}"
            tag = latest_tag(url)
            if tag:
                return pkg, cand, url, tag, raw_composer(cand, tag)
        return pkg, None, None, None, None

    while queue:
        batch = sorted(n for n in queue if n not in done and n not in replaced)
        queue = set()
        if not batch:
            break
        with ThreadPoolExecutor(max_workers=8) as ex:
            results = list(ex.map(resolve, batch))
        for pkg, cand, url, tag, meta in results:
            done.add(pkg)
            if not url:
                failed[pkg] = candidates(pkg)
                continue
            if url.lower() not in known:
                entry = {"type": "vcs", "url": url, "no-api": True}
                repos.append(entry)
                known[url.lower()] = entry
            for n in (meta or {}).get("replace", {}):
                replaced.add(n)
            for n in (meta or {}).get("require", {}):
                if not skip(n) and n not in done:
                    queue.add(n)
        print(f"  discovered {len(done)} packages so far; next batch {len(queue - replaced)}")
    return failed


if "--discover" in sys.argv:
    roots = [a for a in sys.argv[sys.argv.index("--discover") + 1:] if "/" in a and not a.startswith("--")]
    c0 = load()
    failed = discover(c0, roots)
    save(c0)
    print(f"repositories now: {len(c0['repositories']) - 1}")
    if failed:
        print("could not map (add to github-package-map.json):")
        for k, v in failed.items():
            print("  ", k, v)
    sys.exit(0)

c = load()
repos = c.setdefault("repositories", [])
if {"packagist.org": False} not in repos:
    repos.insert(0, {"packagist.org": False})
known_urls = {r.get("url", "").lower() for r in repos if isinstance(r, dict)}
unresolved = {}
env = dict(os.environ, COMPOSER_ALLOW_SUPERUSER="1", COMPOSER_NO_INTERACTION="1")

for round_no in range(1, 60):
    if time.time() - STARTED > MAX_SECONDS:
        print(f"[stopped by time budget after {round_no - 1} rounds; re-run to continue]")
        save(c)
        sys.exit(3)
    save(c)
    left = max(30, int(MAX_SECONDS - (time.time() - STARTED)))
    try:
        r = subprocess.run(
            ["composer", "update", "--no-install", "--no-scripts", "--no-plugins", "--no-audit", "--no-progress", "-W"],
            cwd=PROJECT, env=env, capture_output=True, text=True, timeout=left,
        )
    except subprocess.TimeoutExpired:
        print("[composer call exceeded the time budget; re-run to continue]")
        sys.exit(3)
    log = r.stdout + r.stderr
    if r.returncode == 0:
        print(f"[round {round_no}] RESOLVED. composer.lock written; {len(repos) - 1} GitHub repositories used.")
        sys.exit(0)
    wanted = {p for p in missing_from(log) if "/" in p}
    added = []
    for pkg in sorted(wanted):
        if pkg in unresolved:
            continue
        for cand in candidates(pkg):
            url = f"https://github.com/{cand}"
            if url.lower() in known_urls:
                break
            if exists(url):
                repos.append({"type": "vcs", "url": url, "no-api": True})
                known_urls.add(url.lower())
                added.append(f"{pkg} <- {cand}")
                break
        else:
            unresolved[pkg] = candidates(pkg)
    print(f"[round {round_no}] missing={len(wanted)} added={len(added)} unresolved={len(unresolved)}")
    for a in added:
        print("   +", a)
    if not added:
        print("No progress. Unresolved packages (add owner/repo to scripts/dev/github-package-map.json):")
        for p, tried in unresolved.items():
            print("  ", p, "tried:", tried)
        print("---- last composer output ----")
        print("\n".join(log.strip().splitlines()[-25:]))
        save(c)
        sys.exit(2)
