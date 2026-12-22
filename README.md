# Das Sitare frontend

The storefront and admin for Das Sitare, built with Next.js (App Router), TypeScript and Tailwind CSS. It is deployed to Vercel and talks to the `taraposh-backend` API on Render.

The browser only ever talks to this site: `/api/*` and `/feeds/*` are forwarded to the backend by Next.js rewrites, so admin cookies are first-party and no CORS setup is needed.

## Run it locally

Start the backend first (see its README), then:

```bash
npm install
cp .env.example .env.local
npm run dev            # http://localhost:3000
```

- Store: http://localhost:3000
- Admin: http://localhost:3000/admin (create the owner with the backend's `npm run create-owner`)
- Mocked emails and messages: http://localhost:3000/dev/outbox (development only; the page does not exist in production)

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | development server |
| `npm run check` | typecheck, lint, unit tests and production build |
| `npm test` | unit tests (Vitest) |
| `npm run test:e2e` | browser journeys (Playwright); needs the dev server and backend running with demo products |
| `npm run brand` | redraws every logo, icon and share image from `scripts/brand.mjs` |

## How it is organised

```
src/
  app/(store)/     the shop: home, listing, product, bag, checkout, tracking, order links, policy pages
  app/admin/       the admin (noindex, installable)
  app/dev/         development-only outbox
  components/      ui (buttons, fields, dialog), store, admin, logo
  lib/             api (server), client (browser), formatting, tracking, markdown
  styles/brand-tokens.json   the one token file (same file as the backend's)
public/brand/      logo files: light, dark, Urdu, mark, Instagram profile picture
```

## Design rules that the code keeps

- Colours come only from `brand-tokens.json`. A test fails if the stylesheet drifts from it.
- Product photos are always 4:5 and sit in fixed boxes, so nothing shifts while loading.
- The constellation idea appears in the hero, "Complete the look", order progress, the bag (pieces from one look are joined), and empty, loading and not-found states. Nothing else is decorated with stars.
- The only motion: the line drawing itself, soft image transitions, the bag drawer, and the point of light travelling to the bag. All of it stops under `prefers-reduced-motion`.
- Prices and stock shown in the bag and at checkout always come from the server.

## Deploying

See `SETUP.md` in the backend repo (section "Frontend on Vercel"). Three environment variables: `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL`, and optionally `NEXT_PUBLIC_META_PIXEL_ID`.
