import { randomUUID } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Exception } from '@adonisjs/core/exceptions';
import type { HttpRequest } from '@adonisjs/core/http';
import app from '@adonisjs/core/services/app';
import db from '@adonisjs/lucid/services/db';
import env from '#start/env';
import type { MultipartFile } from '@adonisjs/core/bodyparser';

/**
 * Shared avatar storage.
 *
 * Uploaded images live in the `stored_files` table, so they survive on hosts without a disk and
 * with several instances. Older ones are still on local disk under `<app>/uploads/avatars/`. Both
 * are served publicly via `GET /uploads/avatars/:file` (see uploads_controller).
 * Stored avatar values are always ABSOLUTE URLs so the frontend can render them
 * directly.
 */

export const AVATAR_EXTNAMES = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
export const AVATAR_MAX_SIZE = '2mb';

const AVATAR_SUBDIR = 'uploads/avatars';
const SERVE_PATH = '/uploads/avatars';

/** This API's public address: API_URL on a server, the address of the request on a local machine. */
export function publicOrigin(request: HttpRequest): string {
  const configured = app.inProduction && env.get('API_URL');
  return configured ? new URL(configured).origin : `${request.protocol()}://${request.host()}`;
}

/**
 * `apps/api`, also when running the production build: there the app root is
 * `apps/api/build`, which `npm run build` wipes, so uploads must not live in it
 * (and avatars saved by the dev server would 404).
 */
function projectRoot(): string {
  const root = fileURLToPath(app.appRoot);
  return basename(root.replace(/\/+$/, '')) === 'build' ? dirname(root) : root;
}

function avatarsDir(...segments: string[]): string {
  return join(projectRoot(), AVATAR_SUBDIR, ...segments);
}

/**
 * Validate (done at the controller via request.file constraints) and persist an
 * uploaded avatar, returning its absolute public URL built from `baseUrl`
 * (e.g. `http://localhost:3333`).
 */
export async function storeUpload(file: MultipartFile, baseUrl: string): Promise<string> {
  if (!file.isValid) {
    throw new Exception(file.errors[0]?.message ?? 'Invalid image file', {
      status: 422,
      code: 'E_INVALID_FILE',
    });
  }

  const name = `${randomUUID()}.${file.extname}`;
  await db.table('stored_files').insert({ name, content: await readFile(file.tmpPath!) });

  return `${baseUrl.replace(/\/+$/, '')}${SERVE_PATH}/${name}`;
}

/** Every column that can hold the address of a stored image. */
const AVATAR_COLUMNS = [
  ['users', 'avatar_url'],
  ['profiles', 'avatar_url'],
  ['companies', 'logo_url'],
  ['companies', 'avatar_url'],
  ['team_metadata', 'avatar_url'],
] as const;

/**
 * Delete the stored image at `url`, if it is one of ours and nobody uses it any more: a
 * profile starts with its user's picture, and an address can be entered by hand. Call it
 * after the change that replaced the image is saved.
 */
export async function deleteIfUnused(url: string | null | undefined): Promise<void> {
  const name = url?.match(/\/uploads\/avatars\/([0-9a-f-]{36}\.[a-z]+)$/)?.[1];
  if (!name) return;
  for (const [table, column] of AVATAR_COLUMNS) {
    if (await db.from(table).whereLike(column, `%${SERVE_PATH}/${name}%`).first()) return;
  }
  // Best effort: the change itself is already saved.
  await db
    .from('stored_files')
    .where('name', name)
    .delete()
    .catch(() => {});
  await rm(avatarsDir(name), { force: true }).catch(() => {});
}

/** The picture with this name, or null. */
export async function read(name: string): Promise<Buffer | null> {
  const row = await db.from('stored_files').where('name', name).select('content').first();
  if (row) return row.content;
  const path = resolveServePath(name);
  return path ? readFile(path).catch(() => null) : null;
}

/**
 * Resolve a requested filename to an on-disk path for serving, rejecting any
 * path-traversal attempt. Returns null if the name is unsafe.
 */
export function resolveServePath(filename: string): string | null {
  if (!/^[A-Za-z0-9._-]+$/.test(filename) || filename.includes('..')) return null;
  return avatarsDir(filename);
}
