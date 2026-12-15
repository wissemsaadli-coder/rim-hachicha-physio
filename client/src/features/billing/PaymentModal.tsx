import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { SelectField, TextField } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { errorMessage } from '../../lib/errors';
import { formatMoney, moneyInput, parseMoney } from '../../lib/money';
import type { Invoice, PaymentMethod } from '../../lib/types';
import { useAddPayment } from './api';

const METHODS: PaymentMethod[] = ['cash', 'card', 'cheque', 'transfer', 'other'];

export function PaymentModal({ open, onClose, invoice }: { open: boolean; onClose: () => void; invoice: Invoice }) {
  const { t, i18n } = useTranslation();
  const add = useAddPayment(invoice.id);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [date, setDate] = useState('');
  const [reference, setReference] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAmount(moneyInput(invoice.balance));
    setMethod('cash');
    setDate('');
    setReference('');
    setSubmitted(false);
    add.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const millimes = parseMoney(amount);
  const amountError =
    millimes === null || millimes < 1 ? 'INVALID_AMOUNT' : millimes > invoice.balance ? 'AMOUNT_OVER_BALANCE' : undefined;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (amountError) return;
    try {
      await add.mutateAsync({ amount: millimes!, method, ...(date ? { date } : {}), ...(reference.trim() ? { reference: reference.trim() } : {}) });
      onClose();
    } catch {
      /* shown below */
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={t('billing.recordPayment')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="payment-form" loading={add.isPending}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id="payment-form" onSubmit={submit} className="space-y-4" noValidate>
        {add.isError && <Alert variant="error">{errorMessage(t, add.error)}</Alert>}
        <p className="text-sm text-slate-600">{t('billing.balanceDue', { amount: formatMoney(invoice.balance, i18n.language) })}</p>
        <TextField
          label={t('billing.amountTnd')}
          inputMode="decimal"
          dir="ltr"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          error={submitted && amountError ? t(`validation.${amountError}`) : undefined}
          autoFocus
        />
        <SelectField label={t('billing.paymentMethod')} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
          {METHODS.map((m) => (
            <option key={m} value={m}>
              {t(`billing.method.${m}`)}
            </option>
          ))}
        </SelectField>
        <TextField label={t('billing.paymentDate')} type="date" optional hint={t('billing.todayIfEmpty')} value={date} onChange={(e) => setDate(e.target.value)} />
        <TextField
          label={t('billing.reference')}
          optional
          hint={t('billing.referenceHint')}
          maxLength={100}
          value={reference}
          onChange={(e) => setReference(e.target.value)}
        />
      </form>
    </Modal>
  );
}
