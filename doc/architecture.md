# Architecture

prixElek is a static single-page app (React 19, TypeScript, Vite, Tailwind).
There is no backend of its own: prices are fetched live from supplier sites,
and everything the user changes is kept in the browser.

## Overview

```
Browser (React app)
  ├─ Rexel ──────────────► Rexel price API (direct, user's token)
  ├─ Matériel Électrique ─┐
  └─ Brico Dépôt ─────────┴► proxy ─► supplier product pages
```

Supplier pages cannot be read straight from a browser (CORS), so two suppliers
go through a proxy that exposes the same two routes in both environments:

| Route                              | Development     | Production                    |
| ---------------------------------- | --------------- | ----------------------------- |
| `/proxy/materielelectrique/<slug>` | Vite dev server | Cloudflare Worker (`worker/`) |
| `/api/bricodepot-page?path=<path>` | Vite plugin     | Cloudflare Worker (`worker/`) |

The app prefixes these routes with `VITE_PROXY_BASE_URL` (empty in development).

## Source layout

| Path                 | Content                                                                  |
| -------------------- | ------------------------------------------------------------------------ |
| `src/adapters/`      | One adapter per supplier, all implementing `SupplierAdapter` (`base.ts`) |
| `src/config/`        | Supplier list and VAT rates, proxy base URL, sign-in settings            |
| `src/hooks/`         | State: catalogue, price scan, order, supplier sessions, Google sign-in   |
| `src/components/`    | Price table, order tab, modals, sign-in gate                             |
| `src/services/`      | Catalogue loading and zip import/export, cable pricing, page parsing     |
| `src/types/`         | Shared types (material, price, order, errors)                            |
| `catalogue/`         | Bundled product catalogue (JSON)                                         |
| `tools/`             | Command-line helpers (add a product, probe a supplier)                   |
| `worker/`            | Cloudflare Worker: production proxy and sign-in check                    |
| `tests/integration/` | Live smoke tests against the suppliers                                   |

Unit tests sit next to the file they test (`*.test.ts`, `*.test.tsx`).

## Supplier adapters

Each adapter turns a supplier reference into a price:

| Supplier            | How the price is read       | Session         |
| ------------------- | --------------------------- | --------------- |
| Matériel Électrique | Product page, JSON-LD block | None            |
| Rexel               | Price and availability API  | Bearer token    |
| Brico Dépôt         | Product page, JSON-LD block | Session cookies |

To add a supplier: write an adapter in `src/adapters/`, add it to
`src/config/suppliers.ts`, and add a proxy route if its pages need one.
Background on the approach is in [specs/supplier-data-access.md](specs/supplier-data-access.md).

## Data flow

1. `useCatalogue` loads the bundled catalogue and merges the user's edits from local storage.
2. `usePriceScan` asks each adapter for each product, one supplier request at a time, and stores a result or an error per cell.
3. `PriceTable` shows the comparison; `CommandeTab` builds an order, applies quantity tiers and totals per supplier.

## Where data lives

| Data                             | Location                         |
| -------------------------------- | -------------------------------- |
| Bundled catalogue                | `catalogue/*.json`, in the build |
| Catalogue edits, order           | Browser local storage            |
| Rexel token, Brico Dépôt cookies | Browser local storage            |
| Google sign-in token             | Browser session storage          |
| Allowed e-mails                  | Cloudflare Worker secret         |

## Sign-in

Optional. When enabled, `LoginGate` shows a Google sign-in screen and the Worker
verifies the Google token and the e-mail allowlist on every request. Setup is in
[deployment.md](deployment.md#google-sign-in-optional).

## CI and release

| Workflow               | Trigger                                 | Role                                    |
| ---------------------- | --------------------------------------- | --------------------------------------- |
| `quality.yml`          | push, pull request                      | Prettier, ESLint, TypeScript            |
| `unit-test.yml`        | push, pull request                      | Unit tests with coverage                |
| `integration-test.yml` | manual                                  | Live supplier smoke tests               |
| `rebase-prod.yml`      | manual                                  | Move `prod` onto `main`, then deploy    |
| `web-deploy.yml`       | manual, or started by `rebase-prod.yml` | Build `prod` and upload the site by FTP |
