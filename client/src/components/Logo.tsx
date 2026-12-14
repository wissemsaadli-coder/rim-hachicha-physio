import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';

export function Logo({ to = '/' }: { to?: string }) {
  const { t } = useTranslation();
  return (
    <Link to={to} className="flex items-center gap-2.5 rounded-md">
      <img src="/favicon.svg" alt="" className="size-9" width={36} height={36} />
      <span className="leading-tight">
        <span className="block text-base font-bold text-slate-900">{t('common.appName')}</span>
        <span className="block text-xs font-medium text-brand-700">{t('common.appTagline')}</span>
      </span>
    </Link>
  );
}
