import { ArrowLeft, KeyRound, Pencil, Power, History } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { PageLoader } from '../../components/ui/Spinner';
import { PatientFile } from '../../features/treatment/PatientFile';
import { TempPasswordModal } from '../../features/users/TempPasswordModal';
import { UserFormModal } from '../../features/users/UserFormModal';
import { useResetPassword, useUpdateUser, useUser } from '../../features/users/api';
import { errorMessage } from '../../lib/errors';
import { formatDate, formatDateTime, fullName, initials } from '../../lib/format';
import { useDocumentTitle } from '../../lib/useDocumentTitle';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="text-sm font-medium text-slate-900 sm:col-span-2">{children || '—'}</dd>
    </div>
  );
}

export function UserDetailPage({ role }: { role: 'client' | 'staff' }) {
  const { id = '' } = useParams();
  const { t, i18n } = useTranslation();
  const { can, user: me } = useAuth();
  const { data: user, isLoading, isError, error } = useUser(id);
  const update = useUpdateUser(id);
  const reset = useResetPassword(id);
  const [editOpen, setEditOpen] = useState(false);
  const [confirm, setConfirm] = useState<'reset' | 'toggle' | null>(null);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const backTo = role === 'client' ? '/app/clients' : '/app/team';
  const canWrite = role === 'client' ? can('patients.write') : me?.role === 'admin';
  useDocumentTitle(user ? fullName(user) : undefined);

  if (isLoading) return <PageLoader />;
  if (isError || !user) return <Alert variant="error">{errorMessage(t, error)}</Alert>;

  const name = fullName(user);
  const isSelf = me?.id === user.id;

  const runConfirmed = async () => {
    setActionError(null);
    try {
      if (confirm === 'reset') {
        const res = await reset.mutateAsync();
        setTempPassword(res.temporaryPassword);
      } else if (confirm === 'toggle') {
        await update.mutateAsync({ isActive: !user.isActive });
      }
      setConfirm(null);
    } catch (err) {
      setActionError(errorMessage(t, err));
    }
  };

  return (
    <>
      <Link to={backTo} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-700">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />
        {role === 'client' ? t('users.clientsTitle') : t('users.teamTitle')}
      </Link>

      <div className="mb-6 flex flex-wrap items-center gap-4">
        <span className="flex size-14 items-center justify-center rounded-full bg-brand-100 text-lg font-semibold text-brand-800" aria-hidden>
          {initials(user)}
        </span>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-slate-900">{name}</h1>
          <div className="mt-1 flex flex-wrap gap-2">
            <Badge tone="brand">{t(`roles.${user.role}`)}</Badge>
            <Badge tone={user.isActive ? 'green' : 'red'}>{user.isActive ? t('common.active') : t('common.inactive')}</Badge>
            {user.selfRegistered && <Badge>{t('users.selfRegistered')}</Badge>}
          </div>
        </div>
        {can('audit.read') && (
          <Link
            to={user.role === 'client' ? `/app/activity?patient=${user.id}` : `/app/activity?actor=${user.id}`}
            className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-brand-700 hover:bg-brand-50"
          >
            <History className="size-4" aria-hidden />
            {t('activity.viewHistory')}
          </Link>
        )}
        {canWrite && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setEditOpen(true)}>
              <Pencil className="size-4" aria-hidden />
              {t('common.edit')}
            </Button>
            {!isSelf && (
              <>
                <Button variant="secondary" onClick={() => setConfirm('reset')}>
                  <KeyRound className="size-4" aria-hidden />
                  {t('users.resetPassword')}
                </Button>
                <Button variant={user.isActive ? 'danger' : 'secondary'} onClick={() => setConfirm('toggle')}>
                  <Power className="size-4" aria-hidden />
                  {user.isActive ? t('users.deactivate') : t('users.activate')}
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className={user.role === 'client' ? 'lg:col-span-3' : 'lg:col-span-2'}>
          <CardHeader title={t('users.details')} />
          <dl className="divide-y divide-slate-100 px-5 sm:px-6">
            <Row label={t('users.phone')}>
              <span dir="ltr">{user.phone}</span>
            </Row>
            <Row label={t('users.email')}>
              <span dir="ltr">{user.email}</span>
            </Row>
            {user.role === 'client' && (
              <>
                <Row label={t('users.dateOfBirth')}>{user.dateOfBirth && formatDate(user.dateOfBirth, i18n.language)}</Row>
                <Row label={t('users.gender')}>{user.gender && t(`users.${user.gender}`)}</Row>
              </>
            )}
            <Row label={t('users.language')}>{{ fr: 'Français', ar: 'العربية', en: 'English' }[user.preferredLanguage]}</Row>
            <Row label={t('users.lastLogin')}>{user.lastLoginAt ? formatDateTime(user.lastLoginAt, i18n.language) : t('users.never')}</Row>
            <Row label={t('users.createdOn')}>{formatDate(user.createdAt, i18n.language)}</Row>
          </dl>
        </Card>

        {user.role === 'staff' && (
          <Card>
            <CardHeader title={t('users.permissions')} />
            <ul className="space-y-2 p-5 text-sm">
              {user.permissions.length === 0 && <li className="text-slate-500">—</li>}
              {user.permissions.map((p) => (
                <li key={p} className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-brand-600" aria-hidden />
                  {t(`permissions.${p}`)}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      {user.role === 'client' && <PatientFile patient={user} />}

      <UserFormModal open={editOpen} onClose={() => setEditOpen(false)} role={role} user={user} onSubmit={(input) => update.mutateAsync(input)} />

      <Modal
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === 'reset' ? t('users.resetPassword') : user.isActive ? t('users.deactivate') : t('users.activate')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant={confirm === 'toggle' && user.isActive ? 'danger' : 'primary'}
              loading={reset.isPending || update.isPending}
              onClick={runConfirmed}
            >
              {confirm === 'reset' ? t('users.resetPassword') : user.isActive ? t('users.deactivate') : t('users.activate')}
            </Button>
          </>
        }
      >
        {actionError && (
          <Alert variant="error" className="mb-3">
            {actionError}
          </Alert>
        )}
        <p className="text-sm text-slate-600">
          {confirm === 'reset'
            ? t('users.resetConfirm', { name })
            : user.isActive
              ? t('users.deactivateConfirm', { name })
              : t('users.activate')}
        </p>
      </Modal>

      <TempPasswordModal
        open={Boolean(tempPassword)}
        onClose={() => setTempPassword(null)}
        name={name}
        identifier={user.phone ?? user.email}
        password={tempPassword}
      />
    </>
  );
}
