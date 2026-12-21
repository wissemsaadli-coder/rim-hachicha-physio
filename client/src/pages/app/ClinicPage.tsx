import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { BrandMark } from '../../components/Logo';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, PageHeader } from '../../components/ui/Card';
import { Checkbox, TextField } from '../../components/ui/Field';
import { PageLoader } from '../../components/ui/Spinner';
import { TextArea } from '../../components/ui/TextArea';
import { useSaveClinicIdentity, type ClinicIdentityInput } from '../../features/clinic/api';
import { BRAND_COLORS } from '../../features/clinic/brand';
import { MediaPicker } from '../../features/content/MediaPicker';
import { useSettings } from '../../features/schedule/api';
import { ApiError, mediaUrl } from '../../lib/api';
import { cn } from '../../lib/cn';
import { errorMessage, fieldMessage } from '../../lib/errors';
import type { BrandColor, ClinicSettings } from '../../lib/types';

/** Admin only: what makes the platform this clinic's own. */
export function ClinicPage() {
  const { t } = useTranslation();
  const { data, isLoading, isError, error } = useSettings();
  if (isLoading) return <PageLoader />;
  if (isError || !data) return <Alert variant="error">{errorMessage(t, error)}</Alert>;
  return (
    <>
      <PageHeader title={t('clinic.title')} description={t('clinic.intro')} />
      <ClinicForm settings={data} />
    </>
  );
}

function ClinicForm({ settings }: { settings: ClinicSettings }) {
  const { t } = useTranslation();
  const save = useSaveClinicIdentity();
  const [picking, setPicking] = useState(false);
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState<ClinicIdentityInput>({
    clinicName: settings.clinicName,
    clinicNameAr: settings.clinicNameAr ?? '',
    clinicAddress: settings.clinicAddress ?? '',
    clinicPhone: settings.clinicPhone ?? '',
    clinicEmail: settings.clinicEmail ?? '',
    brandColor: settings.brandColor,
    logoId: settings.logo ?? null,
    allowSignup: settings.allowSignup,
  });
  const set = <K extends keyof ClinicIdentityInput>(key: K, value: ClinicIdentityInput[K]) => {
    setSaved(false);
    setForm((f) => ({ ...f, [key]: value }));
  };
  const fields = save.error instanceof ApiError ? save.error.fieldErrors : {};
  const missingName = !form.clinicName.trim();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (missingName) return;
    save.mutate(form, { onSuccess: () => setSaved(true) });
  };

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <Card>
        <CardHeader title={t('clinic.details')} description={t('clinic.detailsHelp')} />
        <div className="space-y-4 p-5 sm:px-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={t('clinic.name')}
              value={form.clinicName}
              maxLength={150}
              onChange={(e) => set('clinicName', e.target.value)}
              error={missingName ? t('validation.REQUIRED') : undefined}
            />
            <TextField label={t('clinic.nameAr')} hint={t('clinic.nameArHelp')} optional dir="rtl" lang="ar" value={form.clinicNameAr} maxLength={150} onChange={(e) => set('clinicNameAr', e.target.value)} />
            <TextField label={t('users.phone')} optional type="tel" dir="ltr" value={form.clinicPhone} maxLength={30} onChange={(e) => set('clinicPhone', e.target.value)} />
            <TextField
              label={t('users.email')}
              optional
              type="email"
              dir="ltr"
              value={form.clinicEmail}
              maxLength={254}
              onChange={(e) => set('clinicEmail', e.target.value)}
              error={fieldMessage(t, fields.clinicEmail)}
            />
          </div>
          <TextArea label={t('site.address')} optional rows={2} maxLength={300} value={form.clinicAddress} onChange={(e) => set('clinicAddress', e.target.value)} />
        </div>
      </Card>

      <Card>
        <CardHeader title={t('clinic.look')} description={t('clinic.lookHelp')} />
        <div className="grid gap-6 p-5 sm:grid-cols-2 sm:px-6">
          <div>
            <p className="mb-2 text-sm font-medium text-slate-700">{t('clinic.logo')}</p>
            <div className="flex items-center gap-4">
              {form.logoId ? (
                <img src={mediaUrl(`/api/media/${form.logoId}/file`)} alt={t('clinic.logo')} className="size-16 rounded-lg object-contain ring-1 ring-slate-200" />
              ) : (
                <BrandMark className="size-16" />
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => setPicking(true)}>
                  {t('clinic.chooseLogo')}
                </Button>
                {form.logoId && (
                  <Button variant="secondary" size="sm" onClick={() => set('logoId', null)}>
                    {t('clinic.removeLogo')}
                  </Button>
                )}
              </div>
            </div>
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-700">{t('clinic.color')}</legend>
            <div className="flex flex-wrap gap-3">
              {(Object.keys(BRAND_COLORS) as BrandColor[]).map((c) => (
                <label key={c} className="flex cursor-pointer flex-col items-center gap-1 text-xs text-slate-600">
                  <input type="radio" name="brandColor" value={c} checked={form.brandColor === c} onChange={() => set('brandColor', c)} className="peer sr-only" />
                  <span
                    className={cn('size-9 rounded-full ring-offset-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4', form.brandColor === c && 'ring-2 ring-slate-900')}
                    style={{ backgroundColor: BRAND_COLORS[c] }}
                    aria-hidden
                  />
                  {t(`clinic.colors.${c}`)}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </Card>

      <Card>
        <CardHeader title={t('clinic.signup')} />
        <div className="p-5 sm:px-6">
          <Checkbox label={t('clinic.allowSignup')} description={t('clinic.allowSignupHelp')} checked={form.allowSignup} onChange={(e) => set('allowSignup', e.target.checked)} />
        </div>
      </Card>

      <div aria-live="polite" className="empty:hidden">
        {save.isError && <Alert variant="error">{errorMessage(t, save.error)}</Alert>}
        {saved && <Alert variant="success">{t('clinic.saved')}</Alert>}
      </div>
      <div className="flex justify-end">
        <Button type="submit" loading={save.isPending}>
          {t('common.save')}
        </Button>
      </div>
      <MediaPicker open={picking} onClose={() => setPicking(false)} kind="image" onPick={(m) => set('logoId', m.id)} />
    </form>
  );
}
