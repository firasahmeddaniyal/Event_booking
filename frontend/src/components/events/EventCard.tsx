import { motion } from 'framer-motion';
import { Calendar, MapPin } from 'lucide-react';
import type { EventDto } from '../../types/api';
import {
  CATEGORY_LABELS,
  formatCents,
  formatEventDateTime,
  formatShortDateBadge,
} from '../../utils/format';
import { CategoryArtwork } from '../ui/CategoryArtwork';

interface EventCardProps {
  event: EventDto;
  index?: number;
  onSelect: (event: EventDto) => void;
}

export function EventCard({ event, index = 0, onSelect }: EventCardProps) {
  const { month, day } = formatShortDateBadge(event.startsAt);
  const isSoldOut = event.seatsAvailable <= 0;
  const isLowStock = event.seatsAvailable > 0 && event.seatsAvailable <= 5;

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        type: 'spring',
        stiffness: 360,
        damping: 30,
        delay: Math.min(index * 0.04, 0.24),
      }}
      whileHover={{ y: -3 }}
      className="group overflow-hidden rounded-card border border-border bg-surface shadow-card transition-shadow hover:shadow-card-hover"
    >
      <button
        type="button"
        onClick={() => onSelect(event)}
        aria-label={`View details for ${event.name}`}
        className={`flex h-full w-full flex-col text-left ${isSoldOut ? 'opacity-80' : ''}`}
      >
        <div className="w-full">
          <CategoryArtwork category={event.category} code={event.code} heightClass="h-44">
            <div className="absolute left-3.5 top-3.5 rounded-xl bg-white/90 px-2.5 py-1.5 text-center shadow-sm backdrop-blur-md dark:bg-black/70">
              <span className="block text-[10px] font-bold tracking-wider text-danger">
                {month}
              </span>
              <span className="block text-base font-bold leading-none tabular-nums text-ink">
                {day}
              </span>
            </div>
            <span className="absolute right-3.5 top-3.5 rounded-full bg-black/35 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md">
              {CATEGORY_LABELS[event.category] ?? event.category}
            </span>
          </CategoryArtwork>
        </div>

        <div className="flex flex-1 flex-col justify-between p-5">
          <div>
            <h3 className="line-clamp-2 text-lg font-semibold tracking-tight text-ink group-hover:text-accent">
              {event.name}
            </h3>
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-secondary">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-ink-tertiary" aria-hidden="true" />
              <span className="truncate">{event.venue}</span>
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-secondary">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-ink-tertiary" aria-hidden="true" />
              <span>{formatEventDateTime(event.startsAt)}</span>
            </p>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-4">
            <span className="text-base font-semibold tabular-nums text-ink">
              {formatCents(event.ticketPriceCents)}
            </span>

            {isSoldOut ? (
              <span className="rounded-full bg-surface-subtle px-3 py-1 text-xs font-semibold text-ink-tertiary">
                Sold out
              </span>
            ) : isLowStock ? (
              <span className="rounded-full bg-warning/10 px-3 py-1 text-xs font-semibold text-warning">
                Only {event.seatsAvailable} left
              </span>
            ) : (
              <span className="rounded-full bg-surface-subtle px-3 py-1 text-xs font-medium tabular-nums text-ink-secondary">
                {event.seatsAvailable} seats left
              </span>
            )}
          </div>
        </div>
      </button>
    </motion.article>
  );
}
