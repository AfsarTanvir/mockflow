# MockFlow

Mock APIs for teams. Describe an endpoint in the dashboard, and its address answers straight away:
with fixed or generated data, different answers for different requests, delays, and a history you
can go back to.

- `apps/api`: AdonisJS 7, PostgreSQL, Redis (only as a cache)
- `apps/dashboard`: Next.js 16, React 19, Tailwind CSS 4

## Run it on your computer

You need Node 24, npm, and Docker (or your own Postgres 15+ and Redis).

```bash
git clone https://github.com/AfsarTanvir/mockflow.git && cd mockflow
npm install
docker compose up -d                       # Postgres and Redis

cp apps/api/.env.example apps/api/.env     # set APP_SECRET to a long random text
cp apps/dashboard/.env.example apps/dashboard/.env.local

npm run migration:run --workspace @mockflow/api
npm run db:seed --workspace @mockflow/api  # optional: dev@mockflow.test / password123
npm run dev
```

The dashboard is at http://localhost:3001, the API at http://localhost:3333. Without an email
service, the links that would be emailed are printed in the API's log.

## Commands

| Command                                               | What it does                                                       |
| ----------------------------------------------------- | ------------------------------------------------------------------ |
| `npm run dev`                                         | Both apps, with reload                                             |
| `npm run build`                                       | Production build of both                                           |
| `npm run typecheck`, `npm run lint`, `npm run format` | Checks and formatting                                              |
| `npm test --workspace @mockflow/api`                  | API tests. They create and use their own database, `mockflow_test` |
| `npm run migration:run --workspace @mockflow/api`     | Brings the database up to date                                     |

Use npm, and update a package with `npm install <name>@latest`: `npm update` ignores the
`overrides` in `package.json`.

## Put it online

[DEPLOY.md](DEPLOY.md) goes through it step by step, on free plans. Every setting is described in
[`apps/api/.env.example`](apps/api/.env.example).
