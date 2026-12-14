import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LANGUAGES } from '../i18n';
import { cn } from '../lib/cn';

export function LanguageSwitcher({ className, onChange }: { className?: string; onChange?: (lang: string) => void }) {
  const { t, i18n } = useTranslation();
  const current = i18n.resolvedLanguage ?? 'fr';
  return (
    <label className={cn('relative inline-flex items-center', className)}>
      <span className="sr-only">{t('nav.language')}</span>
      <Globe className="pointer-events-none absolute start-2.5 size-4 text-slate-500" aria-hidden />
      <select
        value={current}
        onChange={(e) => {
          void i18n.changeLanguage(e.target.value);
          onChange?.(e.target.value);
        }}
        className="h-9 appearance-none rounded-lg border-0 bg-transparent ps-8 pe-3 text-sm font-medium text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 focus:ring-2 focus:ring-brand-600"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code} lang={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
