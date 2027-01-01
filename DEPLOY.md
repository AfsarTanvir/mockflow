# Put MockFlow online on free plans

| Part      | Host                           | Free plan (checked January 2027)                                    |
| --------- | ------------------------------ | ------------------------------------------------------------------- |
| Database  | [Neon](https://neon.com)       | 1 GB. Sleeps after 5 minutes without use; 100 compute hours a month |
| Redis     | [Upstash](https://upstash.com) | 250 MB, 500,000 commands a month                                    |
| API       | [Render](https://render.com)   | 750 hours a month. Sleeps after 15 minutes without use              |
| Dashboard | [Vercel](https://vercel.com)   | Hobby plan, for non-commercial use                                  |
| Email     | [Brevo](https://www.brevo.com) | 300 emails a day                                                    |

**What free means here:** after 15 quiet minutes the first request, to the dashboard or to a mock,
waits about a minute for the API to wake up. After that it is fast.

Choose the same or the nearest region for the database, Redis and the API. They talk to each other
on every request, so this matters more than being close to you.

## 1. Database (Neon)

1. Create a project.
2. Press **Connect**, turn **Connection pooling off**, and copy the address. It looks like
   `postgresql://…@ep-….aws.neon.tech/neondb?sslmode=require&channel_binding=require`.
   The host must not contain `-pooler`: migrations need a direct connection.

This is `DATABASE_URL`.

## 2. Redis (Upstash)

1. Create a Redis database.
2. Copy the address for TCP clients. It starts with `rediss://` (two s's), not `https://`.

This is `REDIS_URL`. If Redis is down or its limit is used up, MockFlow goes on without the cache.

## 3. Email (Brevo)

Render's free plan blocks the ports for SMTP, so email goes over HTTPS.

1. Add the address you send from under **Senders**, and confirm it. Brevo may ask you to verify a
   domain of your own; emails from one are also less likely to end up in spam.
2. Create an API key (not an SMTP key).

These are `SMTP_FROM`, written as `MockFlow <you@example.com>`, and `BREVO_API_KEY`.

You can skip this step and leave both empty. The links for verifying an address or resetting a
password are then printed in the API's log on Render, where only you can read them.

## 4. API (Render)

1. Choose **New → Blueprint** and your copy of this repository. Render reads
   [`render.yaml`](render.yaml); change `region` there first if Singapore is not near your database.
2. Fill in what it asks for:

   | Setting                                                   | Value                                                                                                                                                |
   | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `DATABASE_URL`, `REDIS_URL`, `BREVO_API_KEY`, `SMTP_FROM` | From the steps above                                                                                                                                 |
   | `API_URL`                                                 | The address of this service, like `https://mockflow-api.onrender.com`                                                                                |
   | `APP_URL`                                                 | The address of the dashboard, like `https://my-mockflow.vercel.app`. You get the real one in step 5; until then it has to be some `https://` address |

3. Wait for the first deploy. It also creates the tables.
4. Open `https://<your API>/health/ready`. It should answer
   `{"status":"ok","database":"up","cache":"up"}`.
5. If Render gave the service another address than you expected, correct `API_URL`.

## 5. Dashboard (Vercel)

1. Import the repository. Set **Root Directory** to `apps/dashboard` and leave the build settings as
   they are.
2. Add the environment variable `NEXT_PUBLIC_API_URL` with the address of the API, without a slash
   at the end. Deploy.
3. In the project settings, set the region for functions to the one nearest to the API, and deploy
   again.
4. Put the dashboard's final address into `APP_URL` on Render and save. It decides which site may
   call the API and where emailed links lead.

After a change of `NEXT_PUBLIC_API_URL`, deploy the dashboard again: it is built into the pages.

## 6. Check it

1. Create an account, and confirm it with the link in the email (or in the log).
2. Create a project and an endpoint. Make the project public in its settings, then open the
   endpoint's address in another tab. A private project answers "No project with slug …" there.
3. Upload a profile picture, and see that it is still there after the next deploy.

**Make yourself a platform admin:** create a company and open it. The last part of its address,
`/companies/<this part>`, goes into a new setting on Render, `MASTER_COMPANY_SLUG`. The owner and
admins of that company then see the admin pages.

## Good to know

- **Limits per visitor.** Signing in and calling mocks are limited per address. If visitors block
  each other although they have different addresses, the API sees the address of a proxy instead of
  theirs. Find the header in which the host passes the visitor's address, and that it overwrites,
  and set it as `CLIENT_IP_HEADER` (behind Cloudflare: `cf-connecting-ip`).
- **Updates.** Both hosts deploy every push to `master`. The API brings the database up to date
  before it starts. A migration can't be undone by going back to an older version, so make a branch
  of the database in Neon before a big update.
- **One instance.** The limits are counted in memory, so run one instance of the API.
- **Storage.** Request logs are deleted after 30 days, and above 10,000 per project. Lower
  `REQUEST_LOG_DAYS` or `REQUEST_LOG_MAX_PER_PROJECT` if the database fills up. Pictures are stored
  in it too, 2 MB each at most.
- **Large imports.** Vercel accepts requests up to 4.5 MB, so larger API files can't be imported
  through the dashboard.
- **Scheduled calls** need the separate scheduler, which these plans don't cover. Without
  `SCHEDULER_URL` the option is shown as not available.
- **`APP_SECRET`** protects the AI keys that people save. If it changes, they have to enter them
  again.

Any host that runs Docker images can run the API: build the `Dockerfile` in the root of the
repository, and set the variables above plus `PORT`.
