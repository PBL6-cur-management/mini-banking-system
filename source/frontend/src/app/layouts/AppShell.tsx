import { LogOut, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useLogout } from '../../auth/useLogout';
import { useSession } from '../../auth/useSession';
import { Modal } from '../../shared/ui/Modal';
import { OperationRecovery } from '../../features/operation-recovery/OperationRecovery';
import type { NavItem } from '../nav';

export function AppShell({ nav, profilePath, brandLabel, dark }: {
  nav: NavItem[]; profilePath: string; brandLabel: string; dark?: boolean;
}) {
  const { user } = useSession();
  const logout = useLogout();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const active = nav.find((item) => item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to));
  const navLinks = (close = false) => nav.map((item) => <NavLink key={item.to} to={item.to} end={item.to === '/'} className="nav-link" onClick={() => { if (close) setMenuOpen(false); }}><item.icon aria-hidden="true" className="size-[18px] shrink-0" />{item.label}</NavLink>);
  return <div className={`app-shell flex min-h-screen bg-surface text-ink${dark ? ' staff-shell' : ''}`}>
    <a href="#main-content" className="skip-link">Đến nội dung chính</a>
    <aside className={`app-sidebar no-print sticky top-0 hidden h-dvh shrink-0 self-start${dark ? ' lg:block' : ' md:block'}`}><div className="flex h-full flex-col overflow-y-auto px-3 py-7">
      <Link to={nav[0].to} className={`mb-1 px-3 text-[23px] font-bold tracking-tight${dark ? ' staff-brand' : ' text-ink'}`}>Mini<span className={dark ? 'staff-brand-accent' : 'text-brand-600'}>Bank</span></Link>
      <p className="mb-8 px-3 text-xs sidebar-caption">{brandLabel}</p>
      <nav aria-label="Điều hướng chính" className="space-y-1">{navLinks()}</nav>
      <div className="mt-auto border-t border-gray-100 pt-5"><p className="px-3 text-xs sidebar-caption">{dark ? 'Không gian nhân viên' : 'Không gian cá nhân'}</p><button type="button" onClick={() => void logout()} className="nav-link mt-2 w-full"><LogOut className="size-[18px]" aria-hidden="true" />Đăng xuất</button></div>
    </div></aside>
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="app-header no-print flex min-h-16 items-center justify-between gap-4 border-b border-gray-100 bg-white px-4 md:px-9">
        <div className="min-w-0"><Link to={nav[0].to} className="text-xl font-bold tracking-tight text-brand-600 md:hidden">MiniBank</Link><span className="hidden truncate text-sm font-medium text-gray-600 md:block">{active?.label ?? brandLabel}</span></div>
        <Link to={profilePath} className="flex min-w-0 items-center gap-3 rounded-lg py-2 text-sm font-medium hover:text-brand-600" aria-label={`Hồ sơ của ${user?.fullName ?? ''}`}><span className="max-w-36 truncate sm:max-w-60">{user?.fullName}</span><span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 font-semibold text-brand-700">{user?.fullName.trim().charAt(0)}</span></Link>
      </header>
      <main id="main-content" tabIndex={-1} className={`main-workspace min-w-0 flex-1 outline-none${dark ? ' staff-main-workspace' : ''}`}><OperationRecovery /><Outlet /></main>
      <footer className="no-print hidden border-t border-gray-200 px-10 py-4 text-xs text-gray-500 md:block">MiniBank · Môi trường mô phỏng phục vụ học tập</footer>
      <nav aria-label="Điều hướng nhanh" className={`no-print fixed inset-x-0 bottom-0 z-30 flex border-t border-gray-200 bg-white px-2 pb-[env(safe-area-inset-bottom)]${dark ? ' lg:hidden' : ' md:hidden'}`}>
        {nav.slice(0, 3).map((item) => <NavLink key={item.to} to={item.to} end={item.to === '/'} className="mobile-nav-item"><item.icon aria-hidden="true" className="size-5" />{item.label}</NavLink>)}
        <button type="button" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className="mobile-nav-item">{menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}Tất cả</button>
      </nav>
    </div>
    <Modal open={menuOpen} title="Điều hướng MiniBank" onClose={() => setMenuOpen(false)}><nav aria-label="Tất cả chức năng" className="space-y-1">{navLinks(true)}</nav><button type="button" className="nav-link mt-4 w-full border-t border-gray-200" onClick={() => void logout()}><LogOut aria-hidden="true" className="size-[18px]" />Đăng xuất</button></Modal>
  </div>;
}
