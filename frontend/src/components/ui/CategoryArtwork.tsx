import { Drama, Mic2, Music, Trophy } from 'lucide-react';
import type { EventCategory } from '../../types/api';

interface CategoryArtworkProps {
  category: EventCategory;
  code?: string;
  heightClass?: string;
  children?: React.ReactNode;
}

const ARTWORK_THEMES: Record<
  EventCategory,
  {
    gradient: string;
    orbA: string;
    orbB: string;
    Icon: typeof Music;
  }
> = {
  concert: {
    gradient: 'from-indigo-600 via-violet-600 to-fuchsia-600',
    orbA: 'bg-cyan-300/35',
    orbB: 'bg-pink-400/35',
    Icon: Music,
  },
  conference: {
    gradient: 'from-sky-600 via-blue-600 to-indigo-700',
    orbA: 'bg-teal-300/35',
    orbB: 'bg-indigo-300/35',
    Icon: Mic2,
  },
  sports: {
    gradient: 'from-emerald-600 via-teal-600 to-cyan-700',
    orbA: 'bg-lime-300/35',
    orbB: 'bg-sky-300/35',
    Icon: Trophy,
  },
  theatre: {
    gradient: 'from-amber-600 via-rose-600 to-purple-700',
    orbA: 'bg-yellow-300/35',
    orbB: 'bg-rose-300/35',
    Icon: Drama,
  },
};

export function CategoryArtwork({
  category,
  code,
  heightClass = 'h-44',
  children,
}: CategoryArtworkProps) {
  const theme = ARTWORK_THEMES[category] ?? ARTWORK_THEMES.concert;
  const { Icon } = theme;

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${theme.gradient} ${heightClass} select-none`}
    >
      <div
        className={`pointer-events-none absolute -left-8 -top-8 h-36 w-36 rounded-full blur-2xl ${theme.orbA}`}
        aria-hidden="true"
      />
      <div
        className={`pointer-events-none absolute -bottom-10 -right-8 h-40 w-40 rounded-full blur-2xl ${theme.orbB}`}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.22),transparent_55%)]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
        aria-hidden="true"
      >
        <Icon className="h-16 w-16 text-white/25" strokeWidth={1.5} />
      </div>
      {code && (
        <span className="pointer-events-none absolute bottom-3 left-4 font-mono text-[11px] font-semibold tracking-widest text-white/75">
          {code}
        </span>
      )}
      {children}
    </div>
  );
}
