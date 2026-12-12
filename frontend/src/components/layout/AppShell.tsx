import type { ReactNode } from 'react';
import { Navbar } from './Navbar';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-sheet"
      >
        Skip to main content
      </a>
      <Navbar />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-container flex-1 px-4 py-8 outline-none sm:px-6 sm:py-10 lg:px-8"
      >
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
