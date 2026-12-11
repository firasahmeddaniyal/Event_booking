import { Router, type RequestHandler } from 'express';
import type { BookingController } from '../controllers/bookingController.js';
import type { EventController } from '../controllers/eventController.js';
import { requireRole } from '../middleware/authMiddleware.js';

export function createEventRouter(
  controller: EventController,
  bookingController: BookingController,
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

  router.post('/:id/book', bookingController.book);
  router.post('/:id/add-seats', requireAdmin, bookingController.addSeats);

  return router;
}
