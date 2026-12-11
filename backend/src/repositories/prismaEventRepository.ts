import { Prisma, type Event as PrismaEvent, type PrismaClient } from '@prisma/client';
import { ConflictError, NotFoundError } from '../domain/errors.js';
import type {
  CreateEventInput,
  EventRepository,
  EventSearchQuery,
  PaginatedResult,
  UpdateEventData,
} from '../domain/ports.js';
import type { EventCategory, EventEntity } from '../domain/types.js';

function mapEvent(record: PrismaEvent): EventEntity {
  return {
    id: record.id,
    code: record.code,
    name: record.name,
    venue: record.venue,
    category: record.category as EventCategory,
    startsAt: record.startsAt,
    ticketPriceCents: record.ticketPriceCents,
    totalSeats: record.totalSeats,
    seatsAvailable: record.seatsAvailable,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export class PrismaEventRepository implements EventRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<EventEntity | null> {
    const record = await this.prisma.event.findUnique({ where: { id } });
    return record ? mapEvent(record) : null;
  }

  async findByCode(code: string): Promise<EventEntity | null> {
    const record = await this.prisma.event.findUnique({ where: { code } });
    return record ? mapEvent(record) : null;
  }

  async create(data: CreateEventInput): Promise<EventEntity> {
    try {
      const record = await this.prisma.event.create({
        data: {
          code: data.code,
          name: data.name,
          venue: data.venue,
          category: data.category,
          startsAt: data.startsAt,
          ticketPriceCents: data.ticketPriceCents,
          totalSeats: data.seatsAvailable,
          seatsAvailable: data.seatsAvailable,
        },
      });
      return mapEvent(record);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError(`Event code "${data.code}" already exists`);
      }
      throw err;
    }
  }

  async getConfirmedSoldSeats(eventId: string): Promise<number> {
    const agg = await this.prisma.booking.aggregate({
      where: { eventId, status: 'CONFIRMED' },
      _sum: { tickets: true },
    });
    return agg._sum.tickets ?? 0;
  }

  async countConfirmedBookings(eventId: string): Promise<number> {
    return this.prisma.booking.count({
      where: { eventId, status: 'CONFIRMED' },
    });
  }

  async update(id: string, data: UpdateEventData): Promise<EventEntity> {
    try {
      const record = await this.prisma.event.update({
        where: { id },
        data,
      });
      return mapEvent(record);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === 'P2002') {
          throw new ConflictError(`Event code "${data.code ?? ''}" already exists`);
        }
        if (err.code === 'P2025') {
          throw new NotFoundError('Event not found');
        }
      }
      throw err;
    }
  }

  /**
   * Atomically verifies zero confirmed bookings remain before cleaning up historical
   * cancelled bookings and deleting the event record.
   */
  async delete(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.event.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundError('Event not found');
      }

      const confirmedCount = await tx.booking.count({
        where: { eventId: id, status: 'CONFIRMED' },
      });
      if (confirmedCount > 0) {
        throw new ConflictError('Cannot delete event with confirmed bookings');
      }

      await tx.booking.deleteMany({
        where: { eventId: id, status: 'CANCELLED' },
      });

      await tx.event.delete({ where: { id } });
    });
  }

  async searchUpcoming(query: EventSearchQuery): Promise<PaginatedResult<EventEntity>> {
    const where = buildUpcomingWhere(query);
    const skip = (query.page - 1) * query.limit;

    const [records, total] = await Promise.all([
      this.prisma.event.findMany({
        where,
        orderBy: { startsAt: 'asc' },
        skip,
        take: query.limit,
      }),
      this.prisma.event.count({ where }),
    ]);

    return {
      items: records.map(mapEvent),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
      },
    };
  }
}

function buildUpcomingWhere(query: EventSearchQuery): Prisma.EventWhereInput {
  const conditions: Prisma.EventWhereInput[] = [{ startsAt: { gt: query.now } }];

  if (query.q) {
    conditions.push({
      OR: [{ name: { contains: query.q } }, { venue: { contains: query.q } }],
    });
  }

  if (query.category) {
    conditions.push({ category: query.category });
  }

  if (query.dateFrom || query.dateTo) {
    conditions.push({
      startsAt: {
        ...(query.dateFrom ? { gte: query.dateFrom } : {}),
        ...(query.dateTo ? { lte: query.dateTo } : {}),
      },
    });
  }

  if (query.priceMin !== undefined || query.priceMax !== undefined) {
    conditions.push({
      ticketPriceCents: {
        ...(query.priceMin !== undefined ? { gte: query.priceMin } : {}),
        ...(query.priceMax !== undefined ? { lte: query.priceMax } : {}),
      },
    });
  }

  return { AND: conditions };
}
