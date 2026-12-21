import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useDemoAccounts } from '../../features/clinic/api';

/** On a demo installation: the accounts to try, each signing in with one click. */
export function DemoAccounts({ onPick, disabled }: { onPick: (email: string, password: string) => void; disabled: boolean }) {
  const { t } = useTranslation();
  const { data } = useDemoAccounts(true);
  if (!data?.accounts.length) return null;
  return (
    <section aria-labelledby="demo-title" className="mb-6 rounded-xl bg-brand-50 p-4 ring-1 ring-brand-200 ring-inset">
      <h2 id="demo-title" className="font-semibold text-slate-900">
        {t('auth.demoTitle')}
      </h2>
      <p className="mt-1 text-sm text-slate-700">{t('auth.demoText')}</p>
      <ul className="mt-3 space-y-2">
        {data.accounts.map((a) => (
          <li key={a.key}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(a.email, data.password)}
              className="flex w-full items-center gap-3 rounded-lg bg-white px-3 py-2.5 text-start shadow-sm ring-1 ring-slate-200 hover:ring-brand-600 disabled:opacity-60"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-900">{t(`auth.demoAccount.${a.key}`)}</span>
                <span className="block truncate text-xs text-slate-600">
                  <bdi dir="ltr">{a.email}</bdi>
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-brand-700 rtl:-scale-x-100" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-slate-700">
        {t('auth.demoPassword')}{' '}
        <code dir="ltr" className="rounded bg-white px-1.5 py-0.5 font-mono whitespace-nowrap text-slate-900 select-all">
          {data.password}
        </code>
      </p>
    </section>
  );
}
