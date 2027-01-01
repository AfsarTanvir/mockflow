import router from '@adonisjs/core/services/router';
import server from '@adonisjs/core/services/server';

server.errorHandler(() => import('../app/exceptions/handler.js'));

server.use([
  () => import('@adonisjs/cors/cors_middleware'),
  () => import('@adonisjs/core/bodyparser_middleware'),
]);

router.use([() => import('@adonisjs/auth/initialize_auth_middleware')]);

export const middleware = router.named({
  auth: () => import('#middleware/auth_middleware'),
  superAdmin: () => import('#middleware/super_admin_middleware'),
  noImpersonation: () => import('#middleware/no_impersonation_middleware'),
  upload: () => import('#middleware/upload_middleware'),
  throttle: () => import('#middleware/throttle_middleware'),
});
