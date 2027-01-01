import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import server from '@adonisjs/core/services/server';

/**
 * The real API on a free port, in this process, so requests share the spec's global
 * database transaction. (testUtils.httpServer() uses PORT, which the dev server holds.)
 */
export async function startApi(): Promise<{ url: string; stop: () => Promise<void> }> {
  await server.boot();
  const node = createServer(server.handle.bind(server));
  server.setNodeServer(node);
  await new Promise<void>((resolve) => node.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(node.address() as AddressInfo).port}`,
    stop: () =>
      new Promise((resolve) => {
        node.close(() => resolve());
        node.closeAllConnections();
      }),
  };
}
