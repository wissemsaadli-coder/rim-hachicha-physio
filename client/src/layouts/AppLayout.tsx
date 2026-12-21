import { Activity, Building2, CalendarDays, History, Newspaper, CalendarPlus, CalendarRange, Clock, Home, Receipt, LayoutDashboard, LogOut, Menu, MessagesSquare, UserCog, Users, UserRound, X, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { Logo } from '../components/Logo';
import { NotificationBell } from '../features/notifications/NotificationBell';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { fullName, initials } from '../lib/format';
import type { Permission, Role, User } from '../lib/types';
import { Toaster } from '../features/notifications/Toaster';
import { RealtimeProvider } from '../features/realtime/RealtimeProvider';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  roles?: Role[];
  permission?: Permission;
}

/** The signed-in area, with live updates and notification pop-ups. */
export function AppLayout() {
  return (
    <RealtimeProvider>
      <AppShell />
      <Toaster />
    </RealtimeProvider>
  );
}

function AppShell() {
  const { t } = useTranslation();
  const { user, logout, can, setUser } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const items: NavItem[] = [
    { to: '/app', label: t('nav.overview'), icon: LayoutDashboard, end: true },
    { to: '/app/appointments', label: t('nav.appointments'), icon: CalendarDays, roles: ['client'] },
    { to: '/app/book', label: t('nav.book'), icon: CalendarPlus, roles: ['client'] },
    { to: '/app/treatment', label: t('nav.treatment'), icon: Activity, roles: ['client'] },
    { to: '/app/bills', label: t('nav.bills'), icon: Receipt, roles: ['client'] },
    { to: '/app/agenda', label: t('nav.agenda'), icon: CalendarRange, permission: 'appointments.read' },
    { to: '/app/clients', label: t('nav.clients'), icon: Users, permission: 'patients.read' },
    { to: '/app/billing', label: t('nav.billing'), icon: Receipt, permission: 'billing.read' },
    { to: '/app/schedule', label: t('nav.schedule'), icon: Clock, permission: 'schedule.read' },
    { to: '/app/content', label: t('nav.content'), icon: Newspaper, permission: 'content.write' },
    { to: '/app/clinic', label: t('nav.clinic'), icon: Building2, roles: ['admin'] },
    { to: '/app/team', label: t('nav.team'), icon: UserCog, roles: ['admin'] },
    { to: '/app/messages', label: t('nav.messages'), icon: MessagesSquare, roles: ['admin'] },
    { to: '/app/activity', label: t('nav.activity'), icon: History, permission: 'audit.read' },
    { to: '/app/account', label: t('nav.account'), icon: UserRound },
  ];
  const visible = items.filter(
    (i) => (!i.roles || i.roles.includes(user.role)) && (!i.permission || can(i.permission)),
  );

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  // Remember the chosen language on the account too.
  const handleLanguage = (lang: string) => {
    void api.patch<{ user: User }>('/auth/me', { preferredLanguage: lang }).then((r) => setUser(r.user)).catch(() => undefined);
  };

  const nav = (
    <nav aria-label={t('nav.mainNavigation')} className="flex flex-1 flex-col gap-1">
      {visible.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
              isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
            )
          }
        >
          <Icon className="size-5 shrink-0" aria-hidden />
          {label}
        </NavLink>
      ))}
      <NavLink to="/" className="mt-auto flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-500 hover:bg-slate-100">
        <Home className="size-5" aria-hidden />
        {t('nav.home')}
      </NavLink>
    </nav>
  );

  const userBlock = (
    <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800" aria-hidden>
        {initials(user)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-900">{fullName(user)}</p>
        <p className="truncate text-xs text-slate-500">{t(`roles.${user.role}`)}</p>
      </div>
      <button
        type="button"
        onClick={handleLogout}
        className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        aria-label={t('nav.logout')}
        title={t('nav.logout')}
      >
        <LogOut className="size-5 rtl:-scale-x-100" />
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh bg-slate-50">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:shadow">
        {t('nav.skipToContent')}
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 start-0 z-20 hidden w-64 flex-col gap-6 border-e border-slate-200 bg-white p-4 lg:flex">
        <Logo to="/app" />
        {nav}
        {userBlock}
      </aside>

      {/* Mobile top bar and drawer */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="rounded-md p-2 text-slate-600 hover:bg-slate-100"
          aria-label={t('nav.openMenu')}
          aria-expanded={mobileOpen}
          aria-controls="app-drawer"
        >
          <Menu className="size-6" />
        </button>
        <Logo to="/app" />
        <NotificationBell />
      </header>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" id="app-drawer">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 start-0 flex w-72 max-w-[85%] flex-col gap-6 bg-white p-4 shadow-xl">
            <div className="flex items-center justify-between">
              <Logo to="/app" />
              <button type="button" onClick={() => setMobileOpen(false)} className="rounded-md p-2 text-slate-500 hover:bg-slate-100" aria-label={t('nav.closeMenu')}>
                <X className="size-5" />
              </button>
            </div>
            {nav}
            <LanguageSwitcher onChange={handleLanguage} />
            {userBlock}
          </div>
        </div>
      )}

      <div className="lg:ps-64">
        <div className="hidden h-14 items-center justify-end gap-3 border-b border-slate-200 bg-white px-6 lg:flex">
          <NotificationBell />
          <LanguageSwitcher onChange={handleLanguage} />
        </div>
        <main id="main" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
