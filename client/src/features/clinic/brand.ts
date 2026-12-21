import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { mediaUrl } from '../../lib/api';
import type { BrandColor, ClinicInfo } from '../../lib/types';
import { cachedClinic, useClinicInfo } from '../content/api';

/** Main shade of each colour theme, the same as brand-700 in index.css. */
export const BRAND_COLORS: Record<BrandColor, string> = {
  teal: '#0f766e',
  blue: '#1d4ed8',
  indigo: '#4338ca',
  violet: '#6d28d9',
  rose: '#be123c',
  green: '#15803d',
};

/** The clinic's name for the visitor's language. */
export function clinicName(clinic: { name: string; nameAr?: string }, lang: string): string {
  return (lang.startsWith('ar') && clinic.nameAr) || clinic.name;
}

/** Name, tagline and logo of the clinic, with neutral words until they are known. */
export function useClinicBrand() {
  const { t, i18n } = useTranslation();
  const { data: clinic } = useClinicInfo();
  const name = clinic ? clinicName(clinic, i18n.language) : t('common.appName');
  const tagline = t('common.appTagline');
  return {
    name,
    // "Cabinet de kinésithérapie X" already says it.
    tagline: name.toLowerCase().includes(tagline.toLowerCase()) ? null : tagline,
    logoUrl: clinic?.logoUrl ? mediaUrl(clinic.logoUrl) : null,
    color: clinic?.brandColor ?? 'teal',
  };
}

function markSvg(color: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" rx="44" fill="${color}"/><circle cx="122" cy="46" r="17" fill="#f59e0b"/><g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="15"><path d="M44 84Q96 92 150 72"/><path d="M112 86Q104 112 94 128"/><path d="M94 128 66 164"/><path d="M94 128Q124 132 136 162"/></g></svg>`;
}

function applyBrand(color: BrandColor, logoUrl: string | null) {
  document.documentElement.dataset.brand = color;
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', BRAND_COLORS[color]);
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon) {
    icon.removeAttribute('type');
    icon.href = logoUrl ?? `data:image/svg+xml,${encodeURIComponent(markSvg(BRAND_COLORS[color]))}`;
  }
}

/** Before the first render: the look seen on the last visit, so the colours do not flash. */
export function applyCachedBrand() {
  const clinic: ClinicInfo | undefined = cachedClinic();
  if (clinic) applyBrand(clinic.brandColor in BRAND_COLORS ? clinic.brandColor : 'teal', clinic.logoUrl ? mediaUrl(clinic.logoUrl) : null);
}

/** Keeps the page's colours and tab icon in step with the clinic's settings. */
export function BrandTheme() {
  const { color, logoUrl } = useClinicBrand();
  useEffect(() => applyBrand(color, logoUrl), [color, logoUrl]);
  return null;
}

/** Where "Book a session" leads: the calendar, after signing up or in when needed. */
export function useBookingLink(): { to: string; state?: { from: string } } {
  const { user } = useAuth();
  const { data: clinic } = useClinicInfo();
  if (user) return { to: user.role === 'client' ? '/app/book' : '/app/agenda' };
  return { to: clinic?.allowSignup ? '/register' : '/login', state: { from: '/app/book' } };
}
