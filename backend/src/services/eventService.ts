import type { Clock } from '../domain/clock.js';
import { ConflictError, NotFoundError, ValidationError } from '../domain/errors.js';
import type {
  CreateEventInput,
  EventRepository,
  PaginatedResult,
  UpdateEventData,
} from '../domain/ports.js';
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

export interface SearchEventsInput {
  q?: string;
  category?: EventCategory;
  dateFrom?: Date;
  dateTo?: Date;
  priceMin?: number;
  priceMax?: number;
  page: number;
  limit: number;
}

/**
 * Normalizes event codes by trimming whitespace and uppercasing so case variants collide.
 */
export function normalizeEventCode(code: string): string {
  return code.trim().toUpperCase();
}

/**
 * Manages event lifecycle, unique normalized codes, capacity guards, and upcoming event discovery.
 */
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

    this.assertFutureStart(input.startsAt);
    await this.assertUniqueCode(code);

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

  async listUpcoming(pagination: {
    page: number;
    limit: number;
  }): Promise<PaginatedResult<EventEntity>> {
    return this.eventRepo.searchUpcoming({
      now: this.clock.now(),
      page: pagination.page,
      limit: pagination.limit,
    });
  }

  async searchUpcoming(input: SearchEventsInput): Promise<PaginatedResult<EventEntity>> {
    if (
      input.priceMin !== undefined &&
      input.priceMax !== undefined &&
      input.priceMin > input.priceMax
    ) {
      throw new ValidationError('priceMin cannot exceed priceMax');
    }

    if (input.dateFrom && input.dateTo && input.dateFrom.getTime() > input.dateTo.getTime()) {
      throw new ValidationError('dateFrom cannot be after dateTo');
    }

    return this.eventRepo.searchUpcoming({
      now: this.clock.now(),
      q: input.q?.trim() || undefined,
      category: input.category,
      dateFrom: input.dateFrom,
      dateTo: input.dateTo,
      priceMin: input.priceMin,
      priceMax: input.priceMax,
      page: input.page,
      limit: input.limit,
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
        await this.assertUniqueCode(normalizedCode, id);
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
      this.assertFutureStart(input.startsAt);
      updateData.startsAt = input.startsAt;
    }
    if (input.ticketPriceCents !== undefined) {
      updateData.ticketPriceCents = input.ticketPriceCents;
    }

    Object.assign(updateData, await this.resolveCapacityUpdate(id, input));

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

  private assertFutureStart(startsAt: Date): void {
    if (startsAt.getTime() <= this.clock.now().getTime()) {
      throw new ValidationError('Event start time must be in the future');
    }
  }

  private async assertUniqueCode(normalizedCode: string, excludeEventId?: string): Promise<void> {
    const collision = await this.eventRepo.findByCode(normalizedCode);
    if (collision && collision.id !== excludeEventId) {
      throw new ConflictError(`Event code "${normalizedCode}" already exists`);
    }
  }

  /**
   * Ensures total capacity is never reduced below seats already committed to confirmed bookings.
   */
  private async resolveCapacityUpdate(
    eventId: string,
    input: UpdateEventInput,
  ): Promise<Pick<UpdateEventData, 'totalSeats' | 'seatsAvailable'>> {
    if (input.totalSeats === undefined && input.seatsAvailable === undefined) {
      return {};
    }

    const soldSeats = await this.eventRepo.getConfirmedSoldSeats(eventId);

    if (input.totalSeats !== undefined) {
      if (input.totalSeats < soldSeats) {
        throw new ConflictError(
          `Cannot lower total capacity (${input.totalSeats}) below seats already sold (${soldSeats})`,
        );
      }
      return {
        totalSeats: input.totalSeats,
        seatsAvailable: input.totalSeats - soldSeats,
      };
    }

    return {
      seatsAvailable: input.seatsAvailable,
      totalSeats: soldSeats + (input.seatsAvailable ?? 0),
    };
  }
}
