import 'reflect-metadata';
import { createServer } from 'node:http';
import { Ignitor, prettyPrintError } from '@adonisjs/core';

const APP_ROOT = new URL('../', import.meta.url);

const IMPORTER = (filePath: string) => {
  if (filePath.startsWith('./') || filePath.startsWith('../')) {
    return import(new URL(filePath, APP_ROOT).href);
  }
  return import(filePath);
};

new Ignitor(APP_ROOT, { importer: IMPORTER })
  .tap((app) => {
    app.listen('SIGTERM', () => app.terminate());
    app.listenIf(app.managedByPm2, 'SIGINT', () => app.terminate());
  })
  .httpServer()
  // Longer than any client or proxy keeps an idle connection. With Node's 5 seconds, the dashboard
  // sometimes used one just as it was closed, and the request failed.
  .start((handler) => createServer({ keepAliveTimeout: 120_000 }, handler))
  .catch((error) => {
    process.exitCode = 1;
    prettyPrintError(error);
  });
