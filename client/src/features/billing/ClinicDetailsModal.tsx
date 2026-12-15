import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { TextArea } from '../../components/ui/TextArea';
import { ApiError } from '../../lib/api';
import { errorMessage, fieldMessage } from '../../lib/errors';
import { moneyInput, parseMoney } from '../../lib/money';
import type { ClinicSettings } from '../../lib/types';
import { useUpdateClinicDetails } from './api';

/** Session price and the practice details printed on every bill. */
export function ClinicDetailsModal({ open, onClose, settings }: { open: boolean; onClose: () => void; settings: ClinicSettings }) {
  const { t } = useTranslation();
  const update = useUpdateClinicDetails();
  const [form, setForm] = useState({ price: '', clinicName: '', clinicAddress: '', clinicPhone: '', clinicEmail: '', taxId: '' });
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({
      price: settings.defaultSessionPrice ? moneyInput(settings.defaultSessionPrice) : '',
      clinicName: settings.clinicName ?? '',
      clinicAddress: settings.clinicAddress ?? '',
      clinicPhone: settings.clinicPhone ?? '',
      clinicEmail: settings.clinicEmail ?? '',
      taxId: settings.taxId ?? '',
    });
    setSubmitted(false);
    update.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const price = form.price.trim() === '' ? 0 : parseMoney(form.price);
  const fieldErrors = update.error instanceof ApiError ? update.error.fieldErrors : {};

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (price === null || !form.clinicName.trim()) return;
    try {
      await update.mutateAsync({
        defaultSessionPrice: price,
        clinicName: form.clinicName.trim(),
        clinicAddress: form.clinicAddress.trim(),
        clinicPhone: form.clinicPhone.trim(),
        clinicEmail: form.clinicEmail.trim(),
        taxId: form.taxId.trim(),
      });
      onClose();
    } catch {
      /* shown below */
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('billing.settingsTitle')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="clinic-form" loading={update.isPending}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id="clinic-form" onSubmit={submit} className="space-y-4" noValidate>
        {update.isError && <Alert variant="error">{errorMessage(t, update.error)}</Alert>}
        <TextField
          label={t('billing.defaultPrice')}
          hint={t('billing.defaultPriceHint')}
          inputMode="decimal"
          dir="ltr"
          placeholder="35"
          value={form.price}
          onChange={(e) => set('price', e.target.value)}
          error={submitted && price === null ? t('validation.INVALID_AMOUNT') : undefined}
        />
        <p className="pt-2 text-sm font-medium text-slate-900">{t('billing.printedDetails')}</p>
        <TextField
          label={t('billing.clinicName')}
          value={form.clinicName}
          maxLength={150}
          onChange={(e) => set('clinicName', e.target.value)}
          error={submitted && !form.clinicName.trim() ? t('validation.REQUIRED') : undefined}
        />
        <TextArea label={t('billing.clinicAddress')} optional rows={2} maxLength={300} value={form.clinicAddress} onChange={(e) => set('clinicAddress', e.target.value)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={t('users.phone')} optional dir="ltr" type="tel" maxLength={30} value={form.clinicPhone} onChange={(e) => set('clinicPhone', e.target.value)} />
          <TextField
            label={t('users.email')}
            optional
            dir="ltr"
            type="email"
            maxLength={254}
            value={form.clinicEmail}
            onChange={(e) => set('clinicEmail', e.target.value)}
            error={fieldMessage(t, fieldErrors.clinicEmail)}
          />
        </div>
        <TextField label={t('billing.taxIdLabel')} optional maxLength={50} value={form.taxId} onChange={(e) => set('taxId', e.target.value)} />
      </form>
    </Modal>
  );
}
