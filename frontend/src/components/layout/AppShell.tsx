import type { ReactNode } from 'react';
import { Navbar } from './Navbar';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <Navbar />
      <main className="mx-auto w-full max-w-container flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {children}
      </main>
      <footer className="border-t border-border py-6 text-center text-xs text-ink-tertiary">
        <div className="mx-auto max-w-container px-4 sm:px-6 lg:px-8">
          EventPass — Crafted for effortless live event reservations.
        </div>
      </footer>
    </div>
  );
}
