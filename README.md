# prixElek 🔌

[![Quality](https://github.com/acatoire/prixElek/actions/workflows/quality.yml/badge.svg)](https://github.com/acatoire/prixElek/actions/workflows/quality.yml)
[![Unit Tests](https://github.com/acatoire/prixElek/actions/workflows/unit-test.yml/badge.svg)](https://github.com/acatoire/prixElek/actions/workflows/unit-test.yml)
[![Deploy](https://github.com/acatoire/prixElek/actions/workflows/web-deploy.yml/badge.svg)](https://github.com/acatoire/prixElek/actions/workflows/web-deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-4-6E9F18?logo=vitest&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)

Price comparison for independent electricians: one catalogue, live prices from
several suppliers side by side, and an order built at the best total.

## Features

- **Price table**: live prices for each product at Matériel Électrique, Rexel and Brico Dépôt.
- **Order**: pick quantities, get quantity-tier prices and the total per supplier.
- **Catalogue**: add a product from a URL, edit it, export and import as a zip.
- **Cables**: prices compared per metre whatever the pack size.
- **Optional Google sign-in**: restrict the site to a hand-kept list of e-mails.

## Quick start

```bash
npm install
npm run dev
```

Then open http://localhost:5173. Requires Node.js 22 or later.

## Documentation

| Topic                                                     | Content                                           |
| --------------------------------------------------------- | ------------------------------------------------- |
| [Getting started](doc/getting-started.md)                 | Local setup, commands, catalogue format           |
| [Architecture](doc/architecture.md)                       | How the app, the adapters and the proxy fit       |
| [Deployment](doc/deployment.md)                           | FTP site, Cloudflare Worker proxy, Google sign-in |
| [Smoke tests](doc/smoke-tests.md)                         | Live tests against suppliers, getting credentials |
| [Specifications](doc/specs/cdc.md)                        | Original product specification (French)           |
| [Supplier data access](doc/specs/supplier-data-access.md) | Design note on reading supplier prices (French)   |

## License

[MIT](LICENSE)
