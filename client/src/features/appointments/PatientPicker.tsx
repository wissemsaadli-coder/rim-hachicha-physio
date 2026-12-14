import { Check, Search } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/cn';
import { fullName } from '../../lib/format';
import type { User } from '../../lib/types';
import { useDebounce } from '../../lib/useDebounce';
import { useUsers } from '../users/api';

export function PatientPicker({ value, onChange }: { value: User | null; onChange: (u: User) => void }) {
  const { t } = useTranslation();
  const id = useId();
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 250);
  const { data, isFetching } = useUsers({ role: 'client', search: debounced, limit: 8 });

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">{t('agenda.patient')}</label>
      <div className="relative">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          id={id}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('users.searchPlaceholder')}
          className="h-10 w-full rounded-lg border-0 ps-9 pe-3 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-600"
        />
      </div>
      <ul className="mt-2 max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-lg ring-1 ring-slate-200" role="listbox" aria-label={t('agenda.patient')}>
        {!isFetching && data?.items.length === 0 && <li className="px-3 py-3 text-sm text-slate-500">{t('common.noResults')}</li>}
        {data?.items.map((u) => {
          const selected = value?.id === u.id;
          return (
            <li key={u.id} role="option" aria-selected={selected}>
              <button
                type="button"
                onClick={() => onChange(u)}
                className={cn('flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-sm hover:bg-slate-50', selected && 'bg-brand-50')}
              >
                <span>
                  <span className="font-medium text-slate-900">{fullName(u)}</span>
                  <bdi dir="ltr" className="ms-2 text-xs text-slate-500">{u.phone ?? u.email}</bdi>
                </span>
                {selected && <Check className="size-4 text-brand-700" aria-hidden />}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
