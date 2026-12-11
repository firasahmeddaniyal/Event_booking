export type Role = 'USER' | 'ADMIN';

export const EVENT_CATEGORIES = ['concert', 'conference', 'sports', 'theatre'] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export type BookingStatus = 'confirmed' | 'cancelled';

export interface UserEntity {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

export type PublicUser = Omit<UserEntity, 'passwordHash'>;

export function toPublicUser(user: UserEntity): PublicUser {
  const { passwordHash: _omitted, ...publicUser } = user;
  return publicUser;
}

export interface EventEntity {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  ticketPriceCents: number;
  totalSeats: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface BookingEventSummary {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  ticketPriceCents: number;
  seatsAvailable: number;
}

export interface BookingEntity {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPriceCents: number;
  bookedAt: Date;
  status: BookingStatus;
  cancelledAt: Date | null;
}

export interface BookingWithEvent extends BookingEntity {
  event: BookingEventSummary;
}
