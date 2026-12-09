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
