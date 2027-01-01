import type { HttpContext } from '@adonisjs/core/http';
import * as AvatarService from '#services/avatar_service';

export default class UploadsController {
  /** GET /uploads/avatars/:file — public, serves a stored avatar image. */
  async avatar({ params, response }: HttpContext) {
    const name: string = params.file;
    if (!AvatarService.resolveServePath(name)) {
      return response.badRequest({ message: 'Invalid file name' });
    }
    const image = await AvatarService.read(name);
    // No cache header here, or the browser keeps showing a broken picture.
    if (!image) return response.notFound({ message: 'Avatar not found' });
    // A new picture gets a new name, so this one never changes.
    response.header('Cache-Control', 'public, max-age=31536000, immutable');
    response.header('X-Content-Type-Options', 'nosniff');
    return response.type(name.split('.').pop()!).send(image);
  }
}
