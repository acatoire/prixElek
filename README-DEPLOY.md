# How to deploy new version

## Build for Production

```powershell
# Create production build
npm run build

# Verify build output
Get-ChildItem dist/

# Preview production build locally
npm run preview
```

## Deploy on production

To deploy you need to have push `dist/` to your branch and got it merged on the main branch.
Create a new release on GitHub.
└── The release will trigger the rebase-prod workflow that will merge the main branch into the production branch
└──This will trigger the web-deploy workflow that will deploy it to production using ftp.


## Production proxy (Cloudflare Worker)

The site is static (FTP), but supplier pages cannot be fetched from the browser
(CORS). In development the Vite dev server proxies them; in production a small
Cloudflare Worker in `worker/` exposes the same two routes:

- `GET /proxy/materielelectrique/<page>`
- `GET /api/bricodepot-page?path=catalogue/...`

### One-time setup

1. In `worker/wrangler.toml`, set `ALLOWED_ORIGINS` to the address the site is
   served from (scheme + host, no trailing slash; comma-separated for several).
2. Deploy the worker:

   ```powershell
   cd worker
   npx wrangler deploy
   ```

   Wrangler prints the worker URL, e.g. `https://prixelek-proxy.<account>.workers.dev`.
3. In the GitHub repository settings, add an Actions **variable** (not a secret)
   named `VITE_PROXY_BASE_URL` with that URL. The deploy workflow passes it to
   the build.

For a manual build, set the variable before building:

```powershell
$env:VITE_PROXY_BASE_URL = "https://prixelek-proxy.<account>.workers.dev"
npm run build
```

Redeploy the worker only when `worker/` changes.

## Google sign-in (optional)

When enabled, the site shows a "Sign in with Google" screen and the worker
only answers for Google accounts whose e-mail is on a list you maintain by
hand. The check is done by the worker: it verifies the Google token signature
and the e-mail on every request.

What it protects: the proxy (price fetching) and the app screen. The static
files themselves (JavaScript bundle, bundled catalogue) stay downloadable by
anyone who knows the site address, as with any static site.

### Setup

1. **Create the Google client ID** — Google Cloud console → APIs & Services →
   Credentials → Create credentials → OAuth client ID → type "Web application".
   Under "Authorized JavaScript origins" add the site address (same value as
   `ALLOWED_ORIGINS`). No redirect URI and no client secret are needed.
2. **Worker** — put the client ID in `GOOGLE_CLIENT_ID` in `worker/wrangler.toml`,
   then set the allowed e-mails (comma-separated) and deploy:

   ```powershell
   cd worker
   npx wrangler secret put ALLOWED_EMAILS
   npx wrangler deploy
   ```

3. **Site** — add the same client ID as the GitHub Actions variable
   `VITE_GOOGLE_CLIENT_ID`, then redeploy the site.

### Allowing or removing someone

Edit `ALLOWED_EMAILS` in the Cloudflare dashboard (Worker → Settings →
Variables and Secrets) or run `npx wrangler secret put ALLOWED_EMAILS` again.
It takes effect immediately; no site redeploy is needed. The list is kept out
of git on purpose.

### Notes

- Sign-in is off when `GOOGLE_CLIENT_ID` is empty on the worker, and the sign-in
  screen is hidden when `VITE_GOOGLE_CLIENT_ID` or `VITE_PROXY_BASE_URL` is unset
  (local development). Enable both sides together.
- A Google session lasts about one hour, after which the sign-in screen comes
  back; Google usually signs the same account in again without a click.
