import { Router, type RequestHandler } from 'express';
import type { BookingController } from '../controllers/bookingController.js';

export function createBookingRouter(
  controller: BookingController,
  requireAuth: RequestHandler,
): Router {
  const router = Router();

  router.use(requireAuth);
  router.get('/me', controller.myBookings);
  router.post('/:id/cancel', controller.cancel);

  return router;
}
