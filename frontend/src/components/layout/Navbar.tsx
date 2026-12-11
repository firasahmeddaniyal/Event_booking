import { LogOut, Menu, Moon, ShieldCheck, Sun, Ticket, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { Button } from '../ui/Button';

export function Navbar() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
      isActive
        ? 'bg-surface text-ink shadow-sm'
        : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
    }`;

  return (
    <header className="glass-surface sticky top-0 z-30 border-b border-border">
      <div className="mx-auto flex h-16 max-w-container items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-ink"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-white shadow-sm">
              <Ticket className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>EventPass</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
            <NavLink to="/" end className={navLinkClass}>
              Discover
            </NavLink>
            <NavLink to="/bookings" className={navLinkClass}>
              My Tickets
            </NavLink>
            {user?.role === 'ADMIN' && (
              <NavLink to="/admin" className={navLinkClass}>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  Admin
                </span>
              </NavLink>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface text-ink-secondary transition hover:text-ink"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {user && (
            <div className="hidden items-center gap-2.5 md:flex">
              <span className="rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-ink-secondary">
                {user.name}
                {user.role === 'ADMIN' && (
                  <span className="ml-1.5 rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                    ADMIN
                  </span>
                )}
              </span>
              <Button variant="ghost" size="sm" onClick={logout} aria-label="Sign out">
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </Button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface text-ink md:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-border bg-surface/95 px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1.5">
            <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
              Discover
            </NavLink>
            <NavLink to="/bookings" className={navLinkClass} onClick={() => setMobileOpen(false)}>
              My Tickets
            </NavLink>
            {user?.role === 'ADMIN' && (
              <NavLink to="/admin" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                Admin Console
              </NavLink>
            )}
            {user && (
              <div className="mt-2 flex items-center justify-between border-t border-border pt-2.5">
                <span className="text-xs font-medium text-ink-secondary">{user.email}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setMobileOpen(false);
                    logout();
                  }}
                >
                  Sign out
                </Button>
              </div>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
