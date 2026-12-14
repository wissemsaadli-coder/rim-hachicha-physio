import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ApiError, api } from '../lib/api';
import { errorMessage, fieldMessage } from '../lib/errors';
import { changePasswordFormSchema, type ChangePasswordFormValues } from '../lib/schemas';
import { Alert } from './ui/Alert';
import { Button } from './ui/Button';
import { PasswordField } from './ui/Field';

export function ChangePasswordForm({ onSuccess }: { onSuccess: () => void | Promise<void> }) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({ resolver: zodResolver(changePasswordFormSchema) });

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setError(null);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      reset();
      await onSuccess();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CURRENT_PASSWORD_INCORRECT') {
        setFieldError('currentPassword', { message: 'CURRENT_PASSWORD_INCORRECT' });
        return;
      }
      if (err instanceof ApiError) {
        for (const [path, code] of Object.entries(err.fieldErrors)) {
          if (path === 'newPassword') setFieldError('newPassword', { message: code });
        }
      }
      setError(errorMessage(t, err));
    }
  });

  const msg = (code?: string) =>
    code === 'CURRENT_PASSWORD_INCORRECT' ? t('errors.CURRENT_PASSWORD_INCORRECT') : fieldMessage(t, code);

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {error && <Alert variant="error">{error}</Alert>}
      <PasswordField
        label={t('auth.currentPassword')}
        autoComplete="current-password"
        error={msg(errors.currentPassword?.message)}
        {...register('currentPassword')}
      />
      <PasswordField
        label={t('auth.newPassword')}
        autoComplete="new-password"
        hint={t('auth.passwordRules')}
        error={msg(errors.newPassword?.message)}
        {...register('newPassword')}
      />
      <PasswordField
        label={t('auth.confirmPassword')}
        autoComplete="new-password"
        error={msg(errors.confirmPassword?.message)}
        {...register('confirmPassword')}
      />
      <Button type="submit" loading={isSubmitting} className="w-full sm:w-auto">
        {isSubmitting ? t('common.saving') : t('auth.changePasswordTitle')}
      </Button>
    </form>
  );
}
