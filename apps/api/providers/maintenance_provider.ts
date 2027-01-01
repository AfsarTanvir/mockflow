import type { ApplicationService } from '@adonisjs/core/types';

const FIRST_RUN_MS = 60_000;
const EVERY_MS = 6 * 60 * 60_000;

/** Deletes old rows a minute after the server starts, then every six hours. */
export default class MaintenanceProvider {
  #timers: NodeJS.Timeout[] = [];

  constructor(protected app: ApplicationService) {}

  async ready() {
    if (this.app.getEnvironment() !== 'web') return;
    const run = () => void this.#run();
    this.#timers = [setTimeout(run, FIRST_RUN_MS), setInterval(run, EVERY_MS)];
    for (const timer of this.#timers) timer.unref();
  }

  async shutdown() {
    for (const timer of this.#timers) clearTimeout(timer);
  }

  async #run() {
    const logger = (await import('@adonisjs/core/services/logger')).default;
    try {
      const { prune } = await import('#services/maintenance_service');
      const { requestLogs, tokens } = await prune();
      if (requestLogs + tokens > 0) {
        logger.info(
          `[maintenance] deleted ${requestLogs} request logs, ${tokens} expired tokens and invites`
        );
      }
    } catch (err) {
      logger.error({ err }, '[maintenance] could not delete old rows, trying again later');
    }
  }
}
