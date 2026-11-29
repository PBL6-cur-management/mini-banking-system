import clsx from 'clsx';
import { ChevronDown, LogOut, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { useLogout } from '../../auth/useLogout';
import { useSession } from '../../auth/useSession';
import type { NavItem } from '../nav';

const MOBILE_TAB_COUNT = 4;

/** Sidebar + top bar + mobile tab bar shared by the customer and staff areas. */
export function AppShell({
  nav,
  profilePath,
  brandLabel,
  dark,
}: {
  nav: NavItem[];
  profilePath: string;
  brandLabel: string;
  dark?: boolean;
}) {
  const { user } = useSession();
  const logout = useLogout();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-surface text-ink">
      <aside
        className={clsx(
          'no-print hidden w-60 shrink-0 flex-col gap-1 p-4 md:flex',
          dark ? 'bg-brand-700 text-white' : 'border-r border-gray-200 bg-white',
        )}
      >
        <div className="mb-6 px-2">
          <p className={clsx('text-xl font-bold', dark ? 'text-white' : 'text-brand-600')}>MiniBank</p>
          <p className={clsx('text-xs', dark ? 'text-white/70' : 'text-gray-500')}>{brandLabel}</p>
        </div>
        {nav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition',
                dark
                  ? isActive
                    ? 'bg-white/15 text-white'
                    : 'text-white/80 hover:bg-white/10'
                  : isActive
                    ? 'bg-brand-50 text-brand-600'
                    : 'text-gray-600 hover:bg-gray-100',
              )
            }
          >
            <item.icon className="size-5" />
            {item.label}
          </NavLink>
        ))}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex h-16 items-center justify-between border-b border-gray-200 bg-white px-4 md:px-8">
          <p className="font-medium">Xin chào, {user?.fullName}</p>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="flex items-center gap-2 rounded-full p-1 hover:bg-gray-100"
            >
              <span className="flex size-9 items-center justify-center rounded-full bg-brand-600 font-semibold text-white">
                {user?.fullName.trim().charAt(0).toUpperCase()}
              </span>
              <ChevronDown className="size-4 text-gray-500" />
            </button>
            {menuOpen && (
              <div role="menu" className="absolute right-0 z-40 mt-2 w-44 rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
                <Link
                  to={profilePath}
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"
                >
                  <UserRound className="size-4" /> Hồ sơ
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void logout()}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"
                >
                  <LogOut className="size-4" /> Đăng xuất
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 py-6 pb-24 md:px-8 md:pb-6">
          <Outlet />
        </main>

        <nav className="no-print fixed inset-x-0 bottom-0 z-30 flex border-t border-gray-200 bg-white md:hidden">
          {nav.slice(0, MOBILE_TAB_COUNT).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                clsx('flex flex-1 flex-col items-center gap-0.5 py-2 text-xs', isActive ? 'text-brand-600' : 'text-gray-500')
              }
            >
              <item.icon className="size-5" />
              {item.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
