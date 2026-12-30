import { Plus, WifiOff } from 'lucide-react';
import { useEffect, useSyncExternalStore } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { cx } from '@/ui/cx';
import { useApp } from './context';
import { TABS, TOOLS, type NavItem } from './navigation';

function useOnline() {
  return useSyncExternalStore(
    (notify) => {
      addEventListener('online', notify);
      addEventListener('offline', notify);
      return () => {
        removeEventListener('online', notify);
        removeEventListener('offline', notify);
      };
    },
    () => navigator.onLine,
  );
}

function Tab({ to, label, icon: Icon }: NavItem) {
  const { pathname } = useLocation();
  const inTools = to === '/more' && TOOLS.some((tool) => pathname.startsWith(tool.to));
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cx(
          'flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-medium',
          isActive || inTools ? 'text-primary' : 'text-muted',
        )
      }
    >
      <Icon size={23} aria-hidden />
      {label}
    </NavLink>
  );
}

export function Shell() {
  const { openEntry } = useApp();
  const online = useOnline();
  const { pathname } = useLocation();
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, which React rejects.
    scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-dvh pt-[env(safe-area-inset-top)] md:pl-64">
      <nav
        aria-label="All sections"
        className="fixed inset-y-0 left-0 hidden w-64 flex-col gap-1 overflow-y-auto border-r border-line bg-surface p-4 md:flex"
      >
        <p className="px-3 pt-2 font-round text-xl font-bold text-primary">SwishSave</p>
        <p className="mb-4 px-3 text-xs text-muted">Save it, until you make it</p>
        <button
          type="button"
          onClick={() => openEntry()}
          className="mb-3 flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary font-semibold text-on-primary"
        >
          <Plus size={20} aria-hidden /> Add expense
        </button>
        {[...TABS.filter((tab) => tab.to !== '/more'), ...TOOLS].map(
          ({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cx(
                  'flex min-h-11 items-center gap-3 rounded-2xl px-3 text-sm font-medium',
                  isActive ? 'bg-sage-soft text-primary' : 'text-muted',
                )
              }
            >
              <Icon size={20} aria-hidden /> {label}
            </NavLink>
          ),
        )}
      </nav>

      {!online && (
        <p
          role="status"
          className="flex items-center justify-center gap-2 bg-gold-soft py-2 text-sm font-medium text-gold"
        >
          <WifiOff size={16} aria-hidden /> You're offline. Everything still works.
        </p>
      )}

      <main className="pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pt-4 md:pb-8">
        <Outlet />
      </main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-surface/90 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <Tab {...TABS[0]!} />
        <Tab {...TABS[1]!} />
        <div className="grid place-items-center">
          <button
            type="button"
            aria-label="Add expense"
            onClick={() => openEntry()}
            className="-mt-6 grid size-15 place-items-center rounded-full bg-primary text-on-primary shadow-lg ring-4 ring-bg transition active:scale-95"
          >
            <Plus size={28} aria-hidden />
          </button>
        </div>
        <Tab {...TABS[2]!} />
        <Tab {...TABS[3]!} />
      </nav>
    </div>
  );
}
