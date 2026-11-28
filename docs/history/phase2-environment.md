# Phase 2 build environment

## Verified toolchain (this sandbox)

| Tool | Result |
|---|---|
| PHP | 8.3.6 (Ubuntu archive) with bcmath, ctype, curl, fileinfo, gd, intl, json, mbstring, openssl, pdo_mysql, tokenizer, xml, zip |
| Composer | 2.7.1 (Ubuntu archive) |
| MySQL | 8.0.46, started with `scripts/dev/db-up.sh` (no systemd here; run it at the start of every command that needs the database) |
| Packagist | **blocked** here (`Could not resolve host: repo.packagist.org`); the sandbox's allow-list cannot be edited on this plan |

## How Laravel was installed without Packagist

GitHub is allowed, so dependencies are resolved from GitHub repositories:

1. `scripts/dev/resolve-github-packages.py backend --discover [extra/packages]` walks each package's `composer.json` (via
   raw.githubusercontent.com), maps package names to GitHub repositories (`scripts/dev/github-package-map.json` holds the
   exceptions, for example `monolog/monolog` is `Seldaek/monolog`) and writes `vcs` repositories into `backend/composer.json`.
2. `scripts/dev/resolve-github-packages.py backend` runs `composer update` until the tree resolves and `composer.lock` exists.
3. `scripts/dev/archive-locked-packages.py backend` exports each locked commit as a small zip and points the lock's `dist`
   at it, so `composer install --prefer-dist` extracts files only. Source installs copy full git history and filled the disk.
   Run it with `--strip` before committing `composer.lock` (the committed lock must not contain local `file://` paths).
   This clone's `backend/composer.lock` is marked `skip-worktree` so the local zip version is not committed by accident.

Not installed: `larastan/phpstan` (its repository stores a PHAR per release and is too large to clone here). Pest 4 is used,
not 5 (Pest 5 needs PHP 8.4). When a machine with Packagist access is available: delete the `repositories` block from
`backend/composer.json` and run `composer update` to get a normal lockfile, then add Larastan.

## Adding a package later

The git cache was deleted to free about 7 GB, so re-resolving everything is no longer possible here. For a new package,
add its lock entry by hand (name, version, source, a zip `dist` made with `git archive`, its `require`) and run
`composer update --lock` to refresh the content hash.
