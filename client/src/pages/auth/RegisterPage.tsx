import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PasswordField, TextField } from '../../components/ui/Field';
import { PageLoader } from '../../components/ui/Spinner';
import { useClinicInfo } from '../../features/content/api';
import { ApiError } from '../../lib/api';
import { errorMessage, fieldMessage } from '../../lib/errors';
import { registerFormSchema, type RegisterFormValues } from '../../lib/schemas';
import type { Language } from '../../lib/types';
import { AuthShell } from './AuthShell';

/** A visitor opens a patient account, then goes straight to the booking calendar. */
export function RegisterPage() {
  const { t, i18n } = useTranslation();
  const { register: signUp } = useAuth();
  const location = useLocation();
  const { data: clinic, isLoading } = useClinicInfo();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { firstName: '', lastName: '', phone: '', email: '', password: '' },
  });

  if (isLoading) return <PageLoader />;
  if (clinic && !clinic.allowSignup) return <Navigate to="/login" replace state={location.state} />;

  // Once signed in, the route itself moves on to the calendar.
  const submit = handleSubmit(async (v) => {
    setError(null);
    try {
      await signUp({
        ...v,
        email: v.email || undefined,
        // Not `language`, which may carry a region the API refuses ("fr-FR").
        preferredLanguage: (i18n.resolvedLanguage ?? 'fr') as Language,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        for (const [path, code] of Object.entries(err.fieldErrors)) setFieldError(path as keyof RegisterFormValues, { message: code });
        if (err.code === 'DUPLICATE_VALUE') return setError(t('auth.alreadyRegistered'));
      }
      setError(errorMessage(t, err));
    }
  });

  return (
    <AuthShell title={t('auth.registerTitle')} subtitle={t('auth.registerSubtitle')}>
      <form onSubmit={submit} className="space-y-5" noValidate>
        {clinic?.demo && <Alert variant="info">{t('auth.demoPrivacy')}</Alert>}
        {error && <Alert variant="error">{error}</Alert>}
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label={t('users.firstName')} autoComplete="given-name" error={fieldMessage(t, errors.firstName?.message)} {...register('firstName')} />
          <TextField label={t('users.lastName')} autoComplete="family-name" error={fieldMessage(t, errors.lastName?.message)} {...register('lastName')} />
        </div>
        <TextField
          label={t('users.phone')}
          hint={t('auth.phoneHint')}
          type="tel"
          autoComplete="tel"
          dir="ltr"
          placeholder="+216 20 123 456"
          error={fieldMessage(t, errors.phone?.message)}
          {...register('phone')}
        />
        <TextField label={t('users.email')} optional type="email" autoComplete="email" dir="ltr" error={fieldMessage(t, errors.email?.message)} {...register('email')} />
        <PasswordField label={t('auth.password')} hint={t('auth.passwordRules')} autoComplete="new-password" error={fieldMessage(t, errors.password?.message)} {...register('password')} />
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {t('auth.createAccount')}
        </Button>
        <p className="border-t border-slate-100 pt-4 text-sm text-slate-600">
          {t('auth.haveAccount')}{' '}
          <Link to="/login" state={location.state} className="font-medium text-brand-700 hover:underline">
            {t('auth.submit')}
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
