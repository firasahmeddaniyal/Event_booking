import type { Clock } from '../domain/clock.js';
import { ConflictError, NotFoundError, ValidationError } from '../domain/errors.js';
import type { CreateEventInput, EventRepository, UpdateEventData } from '../domain/ports.js';
import type { EventCategory, EventEntity } from '../domain/types.js';

export interface UpdateEventInput {
  code?: string;
  name?: string;
  venue?: string;
  category?: EventCategory;
  startsAt?: Date;
  ticketPriceCents?: number;
  totalSeats?: number;
  seatsAvailable?: number;
}

export function normalizeEventCode(code: string): string {
  return code.trim().toUpperCase();
}

export class EventService {
  constructor(
    private readonly eventRepo: EventRepository,
    private readonly clock: Clock,
  ) {}

  async createEvent(input: CreateEventInput): Promise<EventEntity> {
    const code = normalizeEventCode(input.code);
    if (!code) {
      throw new ValidationError('Event code cannot be blank');
    }

    if (input.startsAt.getTime() <= this.clock.now().getTime()) {
      throw new ValidationError('Event start time must be in the future');
    }

    const existing = await this.eventRepo.findByCode(code);
    if (existing) {
      throw new ConflictError(`Event code "${code}" already exists`);
    }

    return this.eventRepo.create({
      code,
      name: input.name.trim(),
      venue: input.venue.trim(),
      category: input.category,
      startsAt: input.startsAt,
      ticketPriceCents: input.ticketPriceCents,
      seatsAvailable: input.seatsAvailable,
    });
  }

  async updateEvent(id: string, input: UpdateEventInput): Promise<EventEntity> {
    const existing = await this.eventRepo.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }

    const updateData: UpdateEventData = {};

    if (input.code !== undefined) {
      const normalizedCode = normalizeEventCode(input.code);
      if (!normalizedCode) {
        throw new ValidationError('Event code cannot be blank');
      }
      if (normalizedCode !== existing.code) {
        const collision = await this.eventRepo.findByCode(normalizedCode);
        if (collision && collision.id !== id) {
          throw new ConflictError(`Event code "${normalizedCode}" already exists`);
        }
      }
      updateData.code = normalizedCode;
    }

    if (input.name !== undefined) {
      updateData.name = input.name.trim();
    }
    if (input.venue !== undefined) {
      updateData.venue = input.venue.trim();
    }
    if (input.category !== undefined) {
      updateData.category = input.category;
    }
    if (input.startsAt !== undefined) {
      if (input.startsAt.getTime() <= this.clock.now().getTime()) {
        throw new ValidationError('Event start time must be in the future');
      }
      updateData.startsAt = input.startsAt;
    }
    if (input.ticketPriceCents !== undefined) {
      updateData.ticketPriceCents = input.ticketPriceCents;
    }

    if (input.totalSeats !== undefined || input.seatsAvailable !== undefined) {
      const soldSeats = await this.eventRepo.getConfirmedSoldSeats(id);
      if (input.totalSeats !== undefined) {
        if (input.totalSeats < soldSeats) {
          throw new ConflictError(
            `Cannot lower total capacity (${input.totalSeats}) below seats already sold (${soldSeats})`,
          );
        }
        updateData.totalSeats = input.totalSeats;
        updateData.seatsAvailable = input.totalSeats - soldSeats;
      } else if (input.seatsAvailable !== undefined) {
        updateData.seatsAvailable = input.seatsAvailable;
        updateData.totalSeats = soldSeats + input.seatsAvailable;
      }
    }

    return this.eventRepo.update(id, updateData);
  }

  async deleteEvent(id: string): Promise<void> {
    const existing = await this.eventRepo.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }

    const confirmedCount = await this.eventRepo.countConfirmedBookings(id);
    if (confirmedCount > 0) {
      throw new ConflictError('Cannot delete event with confirmed bookings');
    }

    await this.eventRepo.delete(id);
  }
}
