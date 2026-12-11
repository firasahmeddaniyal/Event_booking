import { Router, type RequestHandler } from 'express';
import type { EventController } from '../controllers/eventController.js';
import { requireRole } from '../middleware/authMiddleware.js';

export function createEventRouter(
  controller: EventController,
  requireAuth: RequestHandler,
): Router {
  const router = Router();
  const requireAdmin = requireRole('ADMIN');

  router.use(requireAuth);

  router.get('/', controller.list);
  router.get('/search', controller.search);
  router.post('/', requireAdmin, controller.create);
  router.put('/:id', requireAdmin, controller.update);
  router.delete('/:id', requireAdmin, controller.remove);

  return router;
}
