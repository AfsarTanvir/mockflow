# Working on MockFlow

Start with [Run it on your computer](README.md#run-it-on-your-computer).

## Where things are

**API** (`apps/api`): a request goes route → controller → service → query.

- `start/routes.ts`: every address. `app/validators`: what a request may contain.
- `app/controllers`: read the request, call a service, answer. No rules here.
- `app/services`: the rules, who may do what, and the cache.
- `database/migrations`: add a new one, never change one that is on `master`.
  In January 2027 the first 29 were joined into six. A database from before that says
  `relation "users" already exists`: run `npm run db:reset`, and for the tests' database,
  in `apps/api`, `NODE_ENV=test node --import tsx/esm ace migration:fresh`.

The API reference in the admin area is made from the routes and validators, so there is nothing to
write by hand.

**Dashboard** (`apps/dashboard`): pages in `app`, shared parts in `src/components`.

- `src/services`: one function per API call. `src/query`: the hooks pages use.
- Before you build a control, look in `src/components/ui`.
- Colours come from the theme (`bg-background`, `text-muted-foreground`), never a fixed grey or
  white, so light and dark both work. A box is a `Card` or has the class `surface`; a row in a list
  has `row-hover`.
- Movement is CSS only and stops when someone asks for reduced motion.

## Before you open a pull request

```bash
npm run format:check && npm run lint && npm run typecheck
npm test --workspace @mockflow/api
npm run test:browser
```

- The API tests need Postgres and Redis running. They use their own database.
- The browser tests start both apps on ports 3334 and 3002, with the tests' database, so your own
  `npm run dev` can stay on. Run the API tests once before them, which makes that database, and
  `npx playwright install chromium`.
- Look at a change to a page at 1280 and 390 pixels wide, in light and dark.

Make a branch from `master`, keep commits small, and say in the pull request what changes for the
person using it. The same checks run on GitHub.

Found a security problem? Please don't open a public issue. Write to the address under "About" on the
start page.
