# Netlify deployment (frontend)

`netlify.toml` already sets: build `npm run build`, publish `dist`, Node 22, SPA fallback (`/* -> /index.html 200`), security headers and cache rules (`/config.js` never cached, `/assets/*` immutable).

## Option A - deploy the prebuilt ZIP
1. Unzip `SPORTIFIED-2.0-NETLIFY-DIST.zip`.
2. Edit `config.js`: set `apiUrl` to your API origin.
3. Netlify > Add new site > Deploy manually, drag the folder. (The ZIP includes `_redirects` and `netlify.toml` behaviour via `_redirects`; headers need `netlify.toml`, so prefer Option B for headers.)

## Option B - Git deploy (recommended)
1. Push the source to your repository; connect it in Netlify. Settings come from `netlify.toml`.
2. After first deploy, edit `public/config.js` (commit) or override at the CDN so `apiUrl` is your API origin.
3. Domain: put the SPA on `app.example.com` and the API on `api.example.com` (same site, needed for Sanctum cookies).

## Checks
- Reload `/events/anything` directly: must serve the app (SPA fallback).
- Browser console: no CSP violations. `connect-src` allows any https origin; tighten to your API origin plus `https://api.cloudinary.com` when fixed.
- No request goes to `localhost`.
