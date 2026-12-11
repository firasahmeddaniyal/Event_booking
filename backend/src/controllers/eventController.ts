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

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});

const isoOrDateString = z
  .string()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid date string');

const searchQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(140).optional(),
  category: z.enum(EVENT_CATEGORIES).optional(),
  dateFrom: isoOrDateString.optional(),
  dateTo: isoOrDateString.optional(),
  priceMin: z.coerce.number().int().min(0).optional(),
  priceMax: z.coerce.number().int().min(0).optional(),
});

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Expands date-only upper bounds (YYYY-MM-DD) to end-of-day UTC while keeping full ISO timestamps exact.
 */
function parseQueryDate(raw: string, endOfDay: boolean): Date {
  if (endOfDay && DATE_ONLY_PATTERN.test(raw)) {
    return new Date(`${raw}T23:59:59.999Z`);
  }
  return new Date(raw);
}

function getParamId(req: Request): string {
  const id = req.params.id;
  if (!id || typeof id !== 'string') {
    throw new ValidationError('Event id parameter is required');
  }
  return id;
}

export class EventController {
  constructor(private readonly eventService: EventService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const { page, limit } = parseOrThrow(paginationSchema, req.query, 'Invalid pagination query');
    const result = await this.eventService.listUpcoming({ page, limit });
    res.status(200).json({ events: result.items, meta: result.meta });
  };

  search = async (req: Request, res: Response): Promise<void> => {
    const query = parseOrThrow(searchQuerySchema, req.query, 'Invalid search query parameters');
    const result = await this.eventService.searchUpcoming({
      q: query.q,
      category: query.category,
      dateFrom: query.dateFrom ? parseQueryDate(query.dateFrom, false) : undefined,
      dateTo: query.dateTo ? parseQueryDate(query.dateTo, true) : undefined,
      priceMin: query.priceMin,
      priceMax: query.priceMax,
      page: query.page,
      limit: query.limit,
    });
    res.status(200).json({ events: result.items, meta: result.meta });
  };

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
