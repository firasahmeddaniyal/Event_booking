import type { Request, Response } from 'express';
import { z } from 'zod';
import { UnauthorizedError } from '../domain/errors.js';
import type { BookingService } from '../services/bookingService.js';
import { getRequiredParam, parseOrThrow } from './validation.js';

const bookTicketsSchema = z
  .object({
    tickets: z
      .number({ message: 'tickets must be a whole number' })
      .int('tickets must be a whole number')
      .min(1, 'tickets must be at least 1'),
  })
  .strict();

const addSeatsSchema = z
  .object({
    seats: z
      .number({ message: 'seats must be a positive integer' })
      .int('seats must be a positive integer')
      .min(1, 'seats must be at least 1'),
  })
  .strict();

export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  book = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const eventId = getRequiredParam(req);
    const { tickets } = parseOrThrow(bookTicketsSchema, req.body, 'Invalid booking payload');
    const booking = await this.bookingService.bookTickets({
      userId: req.user.sub,
      eventId,
      tickets,
    });
    res.status(201).json({ booking });
  };

  addSeats = async (req: Request, res: Response): Promise<void> => {
    const eventId = getRequiredParam(req);
    const { seats } = parseOrThrow(addSeatsSchema, req.body, 'Invalid add-seats payload');
    const event = await this.bookingService.addSeats(eventId, seats);
    res.status(200).json({ event });
  };

  myBookings = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const bookings = await this.bookingService.getMyBookings(req.user.sub);
    res.status(200).json({ bookings });
  };

  cancel = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const bookingId = getRequiredParam(req);
    const booking = await this.bookingService.cancelBooking(req.user.sub, bookingId);
    res.status(200).json({ booking });
  };
}
