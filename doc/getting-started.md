# Getting started

How to run prixElek on your machine and work on it day to day.

## Requirements

- Node.js 22 or later (CI runs on Node 26) and npm 10 or later
- A recent browser

## Run it

```bash
npm install
npm run dev
```

The app opens on http://localhost:5173. In development the Vite server proxies
supplier pages itself, so no Cloudflare Worker and no Google sign-in are needed.

## Commands

| Command                    | What it does                                                             |
| -------------------------- | ------------------------------------------------------------------------ |
| `npm run dev`              | Start the dev server with hot reload                                     |
| `npm run build`            | Type-check and build the static site into `dist/`                        |
| `npm run preview`          | Serve the built site locally                                             |
| `npm test`                 | Run the unit tests once                                                  |
| `npm run test:watch`       | Run the unit tests in watch mode                                         |
| `npm run test:ci`          | Unit tests with coverage (what CI runs)                                  |
| `npm run test:integration` | Live smoke tests against suppliers, see [smoke-tests.md](smoke-tests.md) |
| `npm run type-check`       | TypeScript check without emitting                                        |
| `npm run lint`             | ESLint on `src` and `tools`                                              |
| `npm run format`           | Format with Prettier                                                     |

Before pushing, run `format:check`, `type-check`, `lint` and `test:ci`: these are
the checks CI enforces. Coverage thresholds are set in `vitest.config.ts`.

## Supplier sessions

| Supplier            | What you need                                                     |
| ------------------- | ----------------------------------------------------------------- |
| Matériel Électrique | Nothing, prices are public                                        |
| Rexel               | Your session token, sent with the bookmarklet in the Rexel window |
| Brico Dépôt         | Usually nothing; session cookies only if its firewall blocks you  |

Tokens and cookies stay in your browser's local storage. They are never written
to the repository. How to get them is described in [smoke-tests.md](smoke-tests.md#credentials).

## The catalogue

The bundled catalogue lives in `catalogue/*.json`, one file per product family.
Each entry looks like this:

```json
{
  "id": "NEX01272241N",
  "nom": "Fil électrique rigide 3g2.5 HO7V-U",
  "marque": "Nexans",
  "categorie": "cables",
  "references_fournisseurs": {
    "materielelectrique": "fil-electrique-rigide-...-p-686448",
    "rexel": "71487492",
    "bricodepot": "p/3427500884041/cable-electrique-r2v-3g2-5-mm-noir-100-m-1"
  }
}
```

- `id` and `nom` are required. A supplier reference set to `null` means the
  product is not sold there.
- Cables can carry an optional `cable` block describing the pack length and
  whether the supplier price is per metre or per pack.

Three ways to add products:

1. In the app, with "add from URL" (a materielelectrique.com product page).
2. From the command line:

   ```bash
   npx tsx tools/add-to-catalogue.ts <catalogue-name> <url>
   ```

3. By editing the JSON files by hand.

The app can also export the catalogue as a zip and import it back; changes made
in the app live in the browser until exported.

## Troubleshooting

- **Port 5173 already in use**: stop the other dev server, or run `npm run dev -- --port 5174`.
- **Brico Dépôt answers 403**: its firewall blocked the session. Paste fresh cookies and scan again more slowly.
- **Rexel answers "auth error"**: the token expired (about one to two hours). Paste a new one.
