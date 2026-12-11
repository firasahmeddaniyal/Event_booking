import type { Request, Response } from 'express';
import { z } from 'zod';
import { ValidationError } from '../domain/errors.js';
import { EVENT_CATEGORIES } from '../domain/types.js';
import type { EventService } from '../services/eventService.js';
import { parseOrThrow } from './validation.js';

const createEventSchema = z
  .object({
    code: z.string().trim().min(1, 'Event code is required').max(40),
    name: z.string().trim().min(2, 'Event name is required').max(140),
    venue: z.string().trim().min(2, 'Venue is required').max(140),
    category: z.enum(EVENT_CATEGORIES),
    startsAt: z.string().datetime({ offset: true, message: 'startsAt must be a UTC ISO datetime' }),
    ticketPriceCents: z.number().int('ticketPriceCents must be an integer').min(0),
    seatsAvailable: z.number().int('seatsAvailable must be an integer').min(1),
  })
  .strict();

const updateEventSchema = z
  .object({
    code: z.string().trim().min(1).max(40).optional(),
    name: z.string().trim().min(2).max(140).optional(),
    venue: z.string().trim().min(2).max(140).optional(),
    category: z.enum(EVENT_CATEGORIES).optional(),
    startsAt: z
      .string()
      .datetime({ offset: true, message: 'startsAt must be a UTC ISO datetime' })
      .optional(),
    ticketPriceCents: z.number().int('ticketPriceCents must be an integer').min(0).optional(),
    totalSeats: z.number().int('totalSeats must be an integer').min(0).optional(),
    seatsAvailable: z.number().int('seatsAvailable must be an integer').min(0).optional(),
  })
  .strict();

function getParamId(req: Request): string {
  const id = req.params.id;
  if (!id || typeof id !== 'string') {
    throw new ValidationError('Event id parameter is required');
  }
  return id;
}

export class EventController {
  constructor(private readonly eventService: EventService) {}

  create = async (req: Request, res: Response): Promise<void> => {
    const input = parseOrThrow(createEventSchema, req.body, 'Invalid event creation payload');
    const event = await this.eventService.createEvent({
      ...input,
      startsAt: new Date(input.startsAt),
    });
    res.status(201).json({ event });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const id = getParamId(req);
    const input = parseOrThrow(updateEventSchema, req.body, 'Invalid event update payload');
    const event = await this.eventService.updateEvent(id, {
      ...input,
      startsAt: input.startsAt !== undefined ? new Date(input.startsAt) : undefined,
    });
    res.status(200).json({ event });
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    const id = getParamId(req);
    await this.eventService.deleteEvent(id);
    res.status(200).json({ deleted: true, id });
  };
}
