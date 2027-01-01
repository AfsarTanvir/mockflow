// npm run setup: from a fresh clone to a working app. Safe to run again: it keeps the .env files
// and the database that are there, and only adds what is missing.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(resolve(dirname(fileURLToPath(import.meta.url)), '..'));

const API_ENV = 'apps/api/.env';
const DASHBOARD_ENV = 'apps/dashboard/.env.local';

const say = (text) => console.log(`\n→ ${text}`);
function stop(text) {
  console.error(`\n✗ ${text}\n`);
  process.exit(1);
}
function run(command, args) {
  return spawnSync(command, args, { stdio: 'inherit' }).status === 0;
}
/** Does something listen there? */
function answers(host, port) {
  return new Promise((done) => {
    const socket = connect({ host, port: Number(port), timeout: 1500 });
    const end = (result) => () => (socket.destroy(), done(result));
    socket.once('connect', end(true));
    socket.once('error', end(false));
    socket.once('timeout', end(false));
  });
}

const needed = Number(readFileSync('.nvmrc', 'utf8'));
if (Number(process.versions.node.split('.')[0]) < needed) {
  stop(`Node ${needed} or newer is needed, this is ${process.version}. With nvm: nvm install`);
}

say('Settings');
if (existsSync(API_ENV)) {
  console.log(`${API_ENV} is there, left as it is`);
} else {
  const secret = randomBytes(32).toString('hex');
  const text = readFileSync(`${API_ENV}.example`, 'utf8');
  writeFileSync(API_ENV, text.replace(/^APP_SECRET=.*$/m, `APP_SECRET=${secret}`), { mode: 0o600 });
  console.log(`${API_ENV} made, with its own APP_SECRET`);
}
if (existsSync(DASHBOARD_ENV)) {
  console.log(`${DASHBOARD_ENV} is there, left as it is`);
} else {
  copyFileSync('apps/dashboard/.env.example', DASHBOARD_ENV);
  console.log(`${DASHBOARD_ENV} made`);
}

if (!existsSync('node_modules')) {
  say('Packages');
  if (!run('npm', ['ci'])) stop('npm ci failed, see above.');
}

say('Postgres and Redis');
process.loadEnvFile(API_ENV); // what is already set in the shell wins, as in the API itself
const { env } = process;
const services = [
  ['postgres', env.DATABASE_URL, env.DB_HOST, env.DB_PORT || 5432],
  ['redis', env.REDIS_URL, env.REDIS_HOST, env.REDIS_PORT || 6379],
];
const missing = [];
for (const [name, url, host, port] of services) {
  if (url) console.log(`${name}: uses the address in ${API_ENV}`);
  else if (!host) console.log(`${name}: not set, the app runs without it`);
  else if (await answers(host, port)) console.log(`${name}: running on ${host}:${port}`);
  else missing.push(name);
}
if (missing.length && !run('docker', ['compose', 'up', '--detach', '--wait', ...missing])) {
  stop(
    `Could not start ${missing.join(' and ')} with Docker. Start them yourself, then try again.`
  );
}

say('Database');
if (!run('npm', ['run', 'migration:run', '--workspace', '@mockflow/api'])) {
  stop(`The database could not be brought up to date. Check the DB_ settings in ${API_ENV}.`);
}

console.log(`
✓ Ready. Start both apps with: npm run dev
  Dashboard http://localhost:3001, API http://localhost:3333

  For an account with example data: npm run db:seed --workspace @mockflow/api
  Then sign in as dev@mockflow.test with the password password123
`);
