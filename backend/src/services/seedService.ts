import type { PrismaClient } from '@prisma/client';
import type { EnvConfig } from '../config/env.js';
import { SystemClock, type Clock } from '../domain/clock.js';
import type { EventCategory } from '../domain/types.js';
import { BcryptPasswordHasher } from './crypto.js';

interface SeedEventTemplate {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  daysFromNow: number;
  hourUtc: number;
  ticketPriceCents: number;
  totalSeats: number;
  seatsAvailable: number;
}

const DEMO_EVENTS: readonly SeedEventTemplate[] = [
  {
    code: 'SYMPH-26',
    name: 'Midnight Philharmonic Gala',
    venue: 'Walt Disney Concert Hall, Los Angeles',
    category: 'concert',
    daysFromNow: 5,
    hourUtc: 20,
    ticketPriceCents: 9500,
    totalSeats: 180,
    seatsAvailable: 3,
  },
  {
    code: 'NEON-LIVE',
    name: 'Aurora Electronic Live',
    venue: 'Red Rocks Amphitheatre, Colorado',
    category: 'concert',
    daysFromNow: 12,
    hourUtc: 21,
    ticketPriceCents: 7800,
    totalSeats: 240,
    seatsAvailable: 64,
  },
  {
    code: 'JAZZ-CLUB',
    name: 'Blue Note Quartet Evening',
    venue: 'Blue Note Jazz Club, New York',
    category: 'concert',
    daysFromNow: 18,
    hourUtc: 22,
    ticketPriceCents: 5400,
    totalSeats: 90,
    seatsAvailable: 0,
  },
  {
    code: 'INDIE-SET',
    name: 'Pacific Coast Acoustic Sessions',
    venue: 'The Greek Theatre, Berkeley',
    category: 'concert',
    daysFromNow: 26,
    hourUtc: 19,
    ticketPriceCents: 6200,
    totalSeats: 150,
    seatsAvailable: 42,
  },
  {
    code: 'DESIGN-FWD',
    name: 'Human Interface Design Summit',
    venue: 'Yerba Buena Center, San Francisco',
    category: 'conference',
    daysFromNow: 7,
    hourUtc: 16,
    ticketPriceCents: 29500,
    totalSeats: 400,
    seatsAvailable: 118,
  },
  {
    code: 'TS-CONF',
    name: 'TypeScript & Systems Engineering Conf',
    venue: 'Seattle Convention Center, Seattle',
    category: 'conference',
    daysFromNow: 15,
    hourUtc: 15,
    ticketPriceCents: 24900,
    totalSeats: 350,
    seatsAvailable: 4,
  },
  {
    code: 'AI-BUILD',
    name: 'Applied Machine Intelligence Forum',
    venue: 'Boston Seaport Forum, Boston',
    category: 'conference',
    daysFromNow: 24,
    hourUtc: 14,
    ticketPriceCents: 39500,
    totalSeats: 500,
    seatsAvailable: 210,
  },
  {
    code: 'CLOUD-DAY',
    name: 'Distributed Cloud Architecture Day',
    venue: 'Austin Convention Center, Austin',
    category: 'conference',
    daysFromNow: 34,
    hourUtc: 15,
    ticketPriceCents: 18500,
    totalSeats: 300,
    seatsAvailable: 95,
  },
  {
    code: 'HOOPS-FIN',
    name: 'Western Conference Finals Game 4',
    venue: 'Chase Center, San Francisco',
    category: 'sports',
    daysFromNow: 6,
    hourUtc: 23,
    ticketPriceCents: 22000,
    totalSeats: 600,
    seatsAvailable: 2,
  },
  {
    code: 'GRAND-PRIX',
    name: 'Coastal Grand Prix Qualifying',
    venue: 'Marina Bay Circuit, Long Beach',
    category: 'sports',
    daysFromNow: 14,
    hourUtc: 18,
    ticketPriceCents: 16500,
    totalSeats: 800,
    seatsAvailable: 175,
  },
  {
    code: 'OPEN-TENNIS',
    name: 'Metropolitan Open Quarterfinals',
    venue: 'Arthur Ashe Stadium, New York',
    category: 'sports',
    daysFromNow: 21,
    hourUtc: 17,
    ticketPriceCents: 14000,
    totalSeats: 500,
    seatsAvailable: 88,
  },
  {
    code: 'DERBY-CUP',
    name: 'Emerald City Championship Derby',
    venue: 'Lumen Field, Seattle',
    category: 'sports',
    daysFromNow: 31,
    hourUtc: 20,
    ticketPriceCents: 8900,
    totalSeats: 700,
    seatsAvailable: 310,
  },
  {
    code: 'HAMLET-MOD',
    name: 'Hamlet — Modern Staging',
    venue: 'Geary Theater, San Francisco',
    category: 'theatre',
    daysFromNow: 9,
    hourUtc: 20,
    ticketPriceCents: 11500,
    totalSeats: 160,
    seatsAvailable: 28,
  },
  {
    code: 'GLASS-MEN',
    name: 'The Glass Menagerie Revival',
    venue: 'Steppenwolf Theatre, Chicago',
    category: 'theatre',
    daysFromNow: 17,
    hourUtc: 19,
    ticketPriceCents: 9200,
    totalSeats: 140,
    seatsAvailable: 5,
  },
  {
    code: 'SWAN-BALLET',
    name: 'Winter Swan Ballet Premiere',
    venue: 'Lincoln Center, New York',
    category: 'theatre',
    daysFromNow: 28,
    hourUtc: 20,
    ticketPriceCents: 17500,
    totalSeats: 220,
    seatsAvailable: 67,
  },
  {
    code: 'SOLARIS-PLY',
    name: 'Solaris Stage Adaptation',
    venue: 'Royal Court Playhouse, Boston',
    category: 'theatre',
    daysFromNow: 38,
    hourUtc: 19,
    ticketPriceCents: 7400,
    totalSeats: 120,
    seatsAvailable: 49,
  },
];

/**
 * Idempotently seeds the admin account (from env vars), demo user account, and sample events.
 */
export async function seedDatabase(
  prisma: PrismaClient,
  env: EnvConfig,
  clock: Clock = new SystemClock(),
): Promise<void> {
  const hasher = new BcryptPasswordHasher();
  const adminEmail = env.ADMIN_EMAIL.trim().toLowerCase();
  const adminHash = await hasher.hash(env.ADMIN_PASSWORD);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: env.ADMIN_NAME.trim(),
      role: 'ADMIN',
      passwordHash: adminHash,
    },
    create: {
      email: adminEmail,
      name: env.ADMIN_NAME.trim(),
      role: 'ADMIN',
      passwordHash: adminHash,
    },
  });

  const demoHash = await hasher.hash('Demo1234!');
  await prisma.user.upsert({
    where: { email: 'demo@eventpass.dev' },
    update: {},
    create: {
      email: 'demo@eventpass.dev',
      name: 'Demo Guest',
      role: 'USER',
      passwordHash: demoHash,
    },
  });

  const baseNow = clock.now();
  for (const tpl of DEMO_EVENTS) {
    const startsAt = new Date(baseNow.getTime() + tpl.daysFromNow * 24 * 60 * 60 * 1000);
    startsAt.setUTCHours(tpl.hourUtc, 0, 0, 0);

    await prisma.event.upsert({
      where: { code: tpl.code },
      update: {},
      create: {
        code: tpl.code,
        name: tpl.name,
        venue: tpl.venue,
        category: tpl.category,
        startsAt,
        ticketPriceCents: tpl.ticketPriceCents,
        totalSeats: tpl.totalSeats,
        seatsAvailable: tpl.seatsAvailable,
      },
    });
  }
}
