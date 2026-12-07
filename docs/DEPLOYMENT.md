# Deploying: GitHub and Vercel

Phase 1 is a static site: `npm run build` produces `apps/web/dist`. It needs no environment variables.

## 1. Push to GitHub

This folder is not a git repository yet. From the repository root:

```bash
git init -b main
git add .
git status            # check that node_modules, dist, test output and any .env files are NOT listed
git commit -m "SK Music Universe — Phase 1 frontend"
```

Create an **empty private** repository on GitHub without a README or .gitignore, then:

```bash
git remote add origin https://github.com/<your-org>/sk-music-universe.git
git push -u origin main
```

Or, with the GitHub CLI: `gh repo create <your-org>/sk-music-universe --private --source=. --push`.

**Before pushing**
- Confirm that `.gitignore` excludes `.env*` (except `.env.example`), `node_modules/`, `dist/` and the Playwright output folders. Phase 1 has no secrets to commit, and none should ever be committed.
- Turn on branch protection for `main` (required CI check, review before merge), Dependabot alerts and secret scanning in the repository settings.

The included workflow, `.github/workflows/ci.yml`, runs lint, unit tests, build and the Playwright suite on bundled Chromium for every push and pull request. It has not yet been run on GitHub.

## 2. Deploy on Vercel

`vercel.json` at the repository root already sets:

| Setting | Value |
| --- | --- |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | `apps/web/dist` |
| SPA fallback | Every route except `/api/*` rewrites to `/index.html`; existing files are served first |
| Serverless functions | `api/*.js` (Node.js): provider status, YouTube search and oEmbed lookups, Jamendo search |
| Security headers | CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP |
| Caching | Hashed `/assets/*` files cached for one year as immutable |

### Through the dashboard
1. Go to vercel.com → **Add New… → Project** and import the GitHub repository.
2. Leave **Root Directory** as the repository root, because `vercel.json` lives there. Framework preset: **Other**. The build settings are taken from `vercel.json`.
3. Set the Node.js version to **22.x** in Project Settings → General.
4. Add the **environment variables** (Project → Settings → Environment Variables, for Production and Preview). They are server-side only; never use a `VITE_` prefix:
   - `YOUTUBE_API_KEY`: a YouTube Data API v3 key restricted to that API.
   - `JAMENDO_CLIENT_ID`: from devportal.jamendo.com. Non-commercial use only.

   Both are optional. Without them, catalogue songs show *Playback unavailable*, and pasted YouTube links still play.
5. Click **Deploy**. Every push to `main` deploys to production, and every pull request gets a preview URL.

### Through the CLI

```bash
npm i -g vercel
vercel login
vercel link            # run in the repository root
vercel                 # preview deployment
vercel --prod          # production deployment
```

### After deploying, check
- Deep links load on a hard refresh, for example `/movie/ddlj`.
- `https://<your-domain>/api/providers` returns JSON that shows which providers are configured. It never contains key values.
- Paste `https://www.youtube.com/watch?v=dQw4w9WgXcQ` into Search and play it: the official YouTube player appears and plays.
- With `YOUTUBE_API_KEY` set, play a catalogue song (for example from `/movie/ddlj`): it plays an official upload or shows *Playback unavailable*.
- Response headers include the CSP, for example with `curl -I https://<your-domain>/`.
- The browser console shows no CSP violations.
- In Vercel, turn on **Deployment Protection** for preview URLs if the prototype must not be public.
