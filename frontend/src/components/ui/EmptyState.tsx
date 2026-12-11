import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-sheet border border-border bg-surface px-6 py-16 text-center shadow-card">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-subtle text-ink-secondary">
        <Icon className="h-7 w-7" aria-hidden="true" strokeWidth={1.6} />
      </div>
      <h3 className="mt-5 text-lg font-semibold tracking-tight text-ink">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-ink-secondary">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
