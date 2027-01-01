import { ExceptionHandler, HttpContext } from '@adonisjs/core/http';
import app from '@adonisjs/core/services/app';

export default class HttpExceptionHandler extends ExceptionHandler {
  protected debug = !app.inProduction;

  /** An unexpected error is in the log, not in the answer: its text can hold SQL or addresses. */
  async handle(error: unknown, ctx: HttpContext) {
    const status = (error as { status?: number } | null)?.status ?? 500;
    if (!this.debug && status >= 500) {
      const message = 'Something went wrong on the server. Try again in a moment.';
      return ctx.response.status(status).send({ message, code: 'E_SERVER' });
    }
    return super.handle(error, ctx);
  }

  async report(error: unknown, ctx: HttpContext) {
    return super.report(error, ctx);
  }
}
