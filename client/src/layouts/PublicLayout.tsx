import { Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useClinicBrand } from '../features/clinic/brand';
import { useClinicInfo } from '../features/content/api';
import { useAuth } from '../auth/AuthContext';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { Logo } from '../components/Logo';
import { cn } from '../lib/cn';

const YEAR = new Date().getFullYear();

export function PublicLayout() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const { pathname, hash } = useLocation();
  const { data: clinic } = useClinicInfo();
  const { name: clinicName } = useClinicBrand();

  // Links such as "/#services" work from any page; other navigations start at the top.
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return;
    }
    const id = decodeURIComponent(hash.slice(1));
    const t = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    return () => window.clearTimeout(t);
  }, [pathname, hash]);

  const links = [
    { to: '/', label: t('nav.home'), end: true },
    { to: '/#services', label: t('nav.services') },
    { to: '/conditions', label: t('nav.conditions') },
    { to: '/#contact', label: t('nav.contact') },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:shadow">
        {t('nav.skipToContent')}
      </a>
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <nav aria-label={t('nav.mainNavigation')} className="hidden items-center gap-6 md:flex">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  cn('text-sm font-medium hover:text-brand-700', isActive && !l.to.includes('#') && !hash ? 'text-brand-700' : 'text-slate-600')
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-3 md:flex">
            <LanguageSwitcher />
            <Link
              to={user ? '/app' : '/login'}
              className="inline-flex h-9 items-center rounded-lg bg-brand-700 px-4 text-sm font-medium text-white hover:bg-brand-800"
            >
              {t('nav.patientArea')}
            </Link>
          </div>
          <button
            type="button"
            className="rounded-md p-2 text-slate-600 hover:bg-slate-100 md:hidden"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? t('nav.closeMenu') : t('nav.openMenu')}
          >
            {open ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
        <div id="mobile-nav" className={cn('border-t border-slate-100 px-4 pb-4 md:hidden', !open && 'hidden')}>
          <nav aria-label={t('nav.mainNavigation')} className="flex flex-col py-2">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} onClick={() => setOpen(false)} className="rounded-md px-2 py-2.5 text-base font-medium text-slate-700 hover:bg-slate-50">
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center justify-between gap-3">
            <LanguageSwitcher />
            <Link
              to={user ? '/app' : '/login'}
              onClick={() => setOpen(false)}
              className="inline-flex h-10 items-center rounded-lg bg-brand-700 px-4 text-sm font-medium text-white"
            >
              {t('nav.patientArea')}
            </Link>
          </div>
        </div>
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-slate-100 bg-slate-50">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm text-slate-600 sm:px-6 md:grid-cols-3">
          <div className="space-y-3">
            <Logo />
            {clinic?.address && <p className="whitespace-pre-line">{clinic.address}</p>}
            {clinic?.phone && (
              <p>
                <a href={`tel:${clinic.phone.replace(/\s/g, '')}`} className="hover:text-brand-700">
                  <bdi dir="ltr">{clinic.phone}</bdi>
                </a>
              </p>
            )}
          </div>
          <nav aria-label={t('nav.footerNavigation')}>
            <ul className="space-y-2">
              {links.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className="hover:text-brand-700">
                    {l.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/login" className="hover:text-brand-700">
                  {t('nav.patientArea')}
                </Link>
              </li>
            </ul>
          </nav>
          <p className="text-slate-500 md:text-end">
            © {YEAR} {clinicName}
          </p>
        </div>
      </footer>
    </div>
  );
}
