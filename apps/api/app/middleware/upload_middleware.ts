import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { HttpContext } from '@adonisjs/core/http';
import type { NextFn } from '@adonisjs/core/types/http';

interface UploadOptions {
  /** false: read the form fields, but don't save the files that come with them. */
  save?: boolean;
}

/**
 * Reads a multipart body. The body parser leaves these alone (`autoProcess: false`), so
 * files are only read on routes that use this, after `auth` has let the request in.
 * Saved files are temporary: one the controller didn't move is removed afterwards.
 */
export default class UploadMiddleware {
  async handle({ request }: HttpContext, next: NextFn, { save = true }: UploadOptions = {}) {
    if (!request.multipart) return next();

    const saved: string[] = [];
    const { multipart } = request;
    multipart.onFile('*', { deferValidations: true }, async (part, report) => {
      const tmpPath = join(tmpdir(), randomUUID());
      if (save) saved.push(tmpPath);
      part.pause();
      part.on('data', report);
      try {
        await pipeline(
          part,
          save
            ? createWriteStream(tmpPath)
            : new Writable({ write: (_chunk, _encoding, done) => done() })
        );
        return save ? { tmpPath } : {};
      } catch (error) {
        multipart.abort(error);
      }
    });

    try {
      await multipart.process();
      return await next();
    } finally {
      await Promise.all(saved.map((path) => rm(path, { force: true })));
    }
  }
}
