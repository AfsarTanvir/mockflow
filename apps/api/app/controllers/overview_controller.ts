import type { HttpContext } from '@adonisjs/core/http';
import { respondError } from '#app/exceptions/respond_error';
import * as OverviewService from '#services/overview_service';
import { overviewValidator } from '#validators/overview_validator';

export default class OverviewController {
  /** GET /api/overview?tz= — totals, traffic per day and latest requests of the user's projects */
  async show({ auth, request, response }: HttpContext) {
    const { tz } = await request.validateUsing(overviewValidator);
    try {
      return response.ok(await OverviewService.forUser(auth.user!.id, tz));
    } catch (error) {
      return respondError(error, response);
    }
  }
}
