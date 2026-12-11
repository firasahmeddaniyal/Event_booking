import type { EventCategory } from '../types/api';

/**
 * Formats integer cents into USD display currency without floating-point rounding drift.
 */
export function formatCents(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

/**
 * Formats an ISO timestamp into readable local date/time strings.
 */
export function formatEventDateTime(iso: string): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDateBadge(iso: string): { month: string; day: string } {
  const date = new Date(iso);
  return {
    month: new Intl.DateTimeFormat('en-US', { month: 'short' }).format(date).toUpperCase(),
    day: new Intl.DateTimeFormat('en-US', { day: 'numeric' }).format(date),
  };
}

export function formatBookedDate(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(iso));
}

export const CATEGORY_LABELS: Record<EventCategory, string> = {
  concert: 'Concerts',
  conference: 'Conference',
  sports: 'Sports',
  theatre: 'Theatre',
};

/**
 * Converts a UTC ISO string into the local YYYY-MM-DDTHH:mm value expected by datetime-local inputs.
 */
export function toDateTimeLocalValue(iso: string): string {
  const date = new Date(iso);
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}
