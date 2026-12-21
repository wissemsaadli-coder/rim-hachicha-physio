import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, PageHeader } from '../../components/ui/Card';
import { Spinner } from '../../components/ui/Spinner';
import { TempPasswordModal } from '../../features/users/TempPasswordModal';
import { UserFormModal } from '../../features/users/UserFormModal';
import { useCreateUser, useUsers } from '../../features/users/api';
import { errorMessage } from '../../lib/errors';
import { formatDate, fullName, initials } from '../../lib/format';
import type { User } from '../../lib/types';
import { useDebounce } from '../../lib/useDebounce';

export function UsersPage({ role }: { role: 'client' | 'staff' }) {
  const { t, i18n } = useTranslation();
  const { can, user: me } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive' | 'all'>('active');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [created, setCreated] = useState<{ user: User; password: string } | null>(null);
  const debouncedSearch = useDebounce(search);

  const { data, isLoading, isError, error, isFetching } = useUsers({ role, search: debouncedSearch, status, page, limit: 20 });
  const createUser = useCreateUser();
  const canWrite = role === 'client' ? can('patients.write') : me?.role === 'admin';
  const basePath = role === 'client' ? '/app/clients' : '/app/team';

  return (
    <>
      <PageHeader
        title={role === 'client' ? t('users.clientsTitle') : t('users.teamTitle')}
        description={role === 'client' ? t('users.clientsIntro') : t('users.teamIntro')}
        actions={
          canWrite && (
            <Button onClick={() => setFormOpen(true)}>
              <Plus className="size-4" aria-hidden />
              {role === 'client' ? t('users.newClient') : t('users.newStaff')}
            </Button>
          )
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">{t('common.search')}</span>
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t('users.searchPlaceholder')}
              className="h-10 w-full rounded-lg border-0 ps-9 pe-3 text-sm ring-1 ring-inset ring-slate-300 placeholder:text-slate-500 focus:ring-2 focus:ring-brand-600"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <span>{t('users.status')}</span>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as typeof status);
                setPage(1);
              }}
              className="h-10 rounded-lg border-0 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-600"
            >
              <option value="active">{t('common.active')}</option>
              <option value="inactive">{t('common.inactive')}</option>
              <option value="all">{t('common.all')}</option>
            </select>
          </label>
          {isFetching && !isLoading && <Spinner className="size-4 text-slate-400" />}
        </div>

        {isLoading ? (
          <div className="flex justify-center p-10 text-brand-700">
            <Spinner className="size-6" label={t('common.loading')} />
          </div>
        ) : isError ? (
          <div className="p-4">
            <Alert variant="error">{errorMessage(t, error)}</Alert>
          </div>
        ) : data && data.items.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">{debouncedSearch ? t('common.noResults') : t('users.empty')}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data?.items.map((u) => (
              <li key={u.id}>
                <Link to={`${basePath}/${u.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50 sm:px-6">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-800" aria-hidden>
                    {initials(u)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-900">{fullName(u)}</p>
                    <p className="truncate text-sm text-slate-500">
                      <bdi dir="ltr">{[u.phone, u.email].filter(Boolean).join(' · ')}</bdi>
                    </p>
                  </div>
                  <div className="hidden text-end text-xs text-slate-500 sm:block">
                    <p>{t('users.lastLogin')}</p>
                    <p className="font-medium text-slate-700">{u.lastLoginAt ? formatDate(u.lastLoginAt, i18n.language) : t('users.never')}</p>
                  </div>
                  {u.selfRegistered && <Badge>{t('users.selfRegistered')}</Badge>}
                  {!u.isActive && <Badge tone="red">{t('common.inactive')}</Badge>}
                  <ChevronRight className="size-4 text-slate-400 rtl:-scale-x-100" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}

        {data && data.pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm sm:px-6">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="size-4 rtl:-scale-x-100" aria-hidden />
              {t('common.previous')}
            </Button>
            <span className="text-slate-500">{t('common.pageOf', { page: data.page, pages: data.pages })}</span>
            <Button variant="secondary" size="sm" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
              {t('common.next')}
              <ChevronRight className="size-4 rtl:-scale-x-100" aria-hidden />
            </Button>
          </div>
        )}
      </Card>

      <UserFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        role={role}
        onSubmit={async (input) => {
          const res = await createUser.mutateAsync({ ...input, role });
          if (res.temporaryPassword) setCreated({ user: res.user, password: res.temporaryPassword });
        }}
      />
      <TempPasswordModal
        open={Boolean(created)}
        onClose={() => setCreated(null)}
        name={created ? fullName(created.user) : ''}
        identifier={created?.user.phone ?? created?.user.email}
        password={created?.password ?? null}
      />
    </>
  );
}
