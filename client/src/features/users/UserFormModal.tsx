import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Checkbox, SelectField, TextField } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { ApiError } from '../../lib/api';
import { errorMessage, fieldMessage } from '../../lib/errors';
import { userFormSchema, type UserFormValues } from '../../lib/schemas';
import { PERMISSIONS, type Permission, type User } from '../../lib/types';
import type { UserInput } from './api';

const DEFAULT_STAFF_PERMISSIONS: Permission[] = [
  'patients.read',
  'patients.write',
  'schedule.read',
  'schedule.write',
  'appointments.read',
  'appointments.write',
  'sessions.read',
  'sessions.write',
  'billing.read',
];

interface Props {
  open: boolean;
  onClose: () => void;
  role: 'client' | 'staff';
  /** When set, the form edits this user; otherwise it creates one. */
  user?: User;
  onSubmit: (input: UserInput) => Promise<unknown>;
}

function toFormValues(user: User | undefined, role: 'client' | 'staff', lang: string): UserFormValues {
  return {
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    dateOfBirth: user?.dateOfBirth ? user.dateOfBirth.slice(0, 10) : '',
    gender: user?.gender ?? '',
    preferredLanguage: user?.preferredLanguage ?? ((['fr', 'ar', 'en'].includes(lang) ? lang : 'fr') as 'fr'),
    permissions: role === 'staff' ? (user?.permissions ?? DEFAULT_STAFF_PERMISSIONS) : undefined,
  };
}

export function UserFormModal({ open, onClose, role, user, onSubmit }: Props) {
  const { t, i18n } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<UserFormValues>({ resolver: zodResolver(userFormSchema), defaultValues: toFormValues(user, role, i18n.language) });

  useEffect(() => {
    if (open) reset(toFormValues(user, role, i18n.language));
  }, [open, user, role, reset, i18n.language]);

  const close = () => {
    setError(null);
    onClose();
  };

  const submit = handleSubmit(async (v) => {
    setError(null);
    const editing = Boolean(user);
    // On edit, an emptied optional field is sent as null so the API removes it.
    const empty = editing ? null : undefined;
    const input: UserInput = {
      firstName: v.firstName,
      lastName: v.lastName,
      email: v.email || empty,
      phone: v.phone || empty,
      dateOfBirth: v.dateOfBirth || empty,
      gender: v.gender || empty,
      preferredLanguage: v.preferredLanguage,
      ...(role === 'staff' ? { permissions: (v.permissions ?? []) as Permission[] } : {}),
    };
    try {
      await onSubmit(input);
      close();
    } catch (err) {
      if (err instanceof ApiError) {
        const fields = err.fieldErrors;
        for (const [path, code] of Object.entries(fields)) {
          setFieldError(path as keyof UserFormValues, { message: code });
        }
        if (err.code === 'DUPLICATE_VALUE') {
          const dup = (err.details as { fields?: string[] } | undefined)?.fields ?? [];
          for (const f of dup) if (f === 'email' || f === 'phone') setFieldError(f, { message: 'DUPLICATE' });
        }
      }
      setError(errorMessage(t, err));
    }
  });

  const msg = (code?: string) => (code === 'DUPLICATE' ? t('errors.DUPLICATE_VALUE') : fieldMessage(t, code));
  const title = user
    ? t('users.editTitle', { name: `${user.firstName} ${user.lastName}` })
    : role === 'staff'
      ? t('users.newStaff')
      : t('users.newClient');

  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="user-form" loading={isSubmitting}>
            {user ? t('common.save') : t('common.create')}
          </Button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit} className="space-y-5" noValidate>
        {error && <Alert variant="error">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={t('users.firstName')} autoComplete="off" error={msg(errors.firstName?.message)} {...register('firstName')} />
          <TextField label={t('users.lastName')} autoComplete="off" error={msg(errors.lastName?.message)} {...register('lastName')} />
          <TextField
            label={t('users.email')}
            type="email"
            dir="ltr"
            autoComplete="off"
            optional
            error={msg(errors.email?.message)}
            {...register('email')}
          />
          <TextField
            label={t('users.phone')}
            type="tel"
            dir="ltr"
            placeholder="+216 20 123 456"
            autoComplete="off"
            optional
            error={msg(errors.phone?.message)}
            {...register('phone')}
          />
        </div>
        <p className="-mt-2 text-xs text-slate-500">{t('users.identifierHelp')}</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {role === 'client' && (
            <>
              <TextField label={t('users.dateOfBirth')} type="date" optional error={msg(errors.dateOfBirth?.message)} {...register('dateOfBirth')} />
              <SelectField label={t('users.gender')} optional {...register('gender')}>
                <option value="">{t('users.notSpecified')}</option>
                <option value="female">{t('users.female')}</option>
                <option value="male">{t('users.male')}</option>
              </SelectField>
            </>
          )}
          <SelectField label={t('users.language')} {...register('preferredLanguage')}>
            <option value="fr">Français</option>
            <option value="ar">العربية</option>
            <option value="en">English</option>
          </SelectField>
        </div>
        {role === 'staff' && (
          <fieldset>
            <legend className="text-sm font-medium text-slate-700">{t('users.permissions')}</legend>
            <p className="mb-3 text-xs text-slate-500">{t('users.permissionsHelp')}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {PERMISSIONS.map((p) => (
                <Checkbox key={p} label={t(`permissions.${p}`)} value={p} {...register('permissions')} />
              ))}
            </div>
          </fieldset>
        )}
      </form>
    </Modal>
  );
}
