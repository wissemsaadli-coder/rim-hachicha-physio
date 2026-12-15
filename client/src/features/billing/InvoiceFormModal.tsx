import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Checkbox, TextField } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { TextArea } from '../../components/ui/TextArea';
import { fmtDateTime, inZone } from '../../lib/datetime';
import { errorMessage } from '../../lib/errors';
import { fullName, toDateInput } from '../../lib/format';
import { formatMoney, moneyInput, parseMoney } from '../../lib/money';
import type { Invoice, User } from '../../lib/types';
import { PatientPicker } from '../appointments/PatientPicker';
import { useSettings } from '../schedule/api';
import { useSaveInvoice, useUnbilledSessions, type InvoiceInput } from './api';

type Line = { key: string; description: string; quantity: string; unitPrice: string; sessionId?: string };

let seq = 0;
const key = () => `l${++seq}`;

interface Props {
  open: boolean;
  onClose: () => void;
  /** Fixed patient (from the patient file); otherwise a picker is shown. */
  patient?: Pick<User, 'id' | 'firstName' | 'lastName'> | null;
  invoice?: Invoice | null;
  onSaved?: (invoice: Invoice) => void;
}

function linesOf(invoice?: Invoice | null): Line[] {
  return (invoice?.items ?? []).map((i) => ({
    key: key(),
    description: i.description,
    quantity: String(i.quantity),
    unitPrice: moneyInput(i.unitPrice),
    sessionId: i.session,
  }));
}

export function InvoiceFormModal({ open, onClose, patient: fixedPatient, invoice, onSaved }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data: settings } = useSettings();
  const tz = settings?.timezone ?? 'Africa/Tunis';
  const save = useSaveInvoice();
  const [picked, setPicked] = useState<User | null>(null);
  const invoicePatient =
    invoice && typeof invoice.patient === 'object'
      ? { id: invoice.patient.id ?? invoice.patient._id ?? '', firstName: invoice.patient.firstName, lastName: invoice.patient.lastName }
      : null;
  const patient = fixedPatient ?? invoicePatient ?? picked;
  const unbilled = useUnbilledSessions(open && !invoice ? patient?.id : undefined);
  const [lines, setLines] = useState<Line[]>([]);
  const [issueDate, setIssueDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPicked(null);
    setLines(linesOf(invoice));
    setIssueDate(toDateInput(invoice?.issueDate));
    setDueDate(toDateInput(invoice?.dueDate));
    setNotes(invoice?.notes ?? '');
    setSubmitted(false);
    save.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, invoice?.id]);

  const sessionLabel = t('billing.sessionLine');
  const price = unbilled.data?.defaultSessionPrice ?? settings?.defaultSessionPrice ?? 0;

  const toggleSession = (s: { id: string; date: string }, checked: boolean) =>
    setLines((ls) =>
      checked
        ? [
            ...ls,
            {
              key: key(),
              description: `${sessionLabel} — ${inZone(s.date, tz, lang).toFormat('dd/MM/yyyy')}`,
              quantity: '1',
              unitPrice: moneyInput(price),
              sessionId: s.id,
            },
          ]
        : ls.filter((l) => l.sessionId !== s.id),
    );

  const setLine = (k: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...patch } : l)));

  const parsed = useMemo(
    () =>
      lines.map((l) => ({
        ...l,
        qty: /^\d+$/.test(l.quantity) ? Number(l.quantity) : null,
        price: parseMoney(l.unitPrice),
      })),
    [lines],
  );
  const total = parsed.reduce((sum, l) => sum + (l.qty ?? 0) * (l.price ?? 0), 0);
  const invalid = parsed.some((l) => !l.description.trim() || !l.qty || l.qty < 1 || l.price === null);

  // Amounts are frozen once money was received; only dates and notes can change.
  const hasPayments = Boolean(invoice?.payments.length);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!patient || (!hasPayments && (!lines.length || invalid))) return;
    const input: InvoiceInput & { id?: string } = {
      id: invoice?.id,
      patientId: patient.id,
      ...(issueDate ? { issueDate } : {}),
      dueDate: dueDate || null,
      notes: notes.trim(),
      items: parsed.map((l) => ({
        description: l.description.trim(),
        quantity: l.qty!,
        unitPrice: l.price!,
        ...(l.sessionId ? { sessionId: l.sessionId } : {}),
      })),
    };
    if (!invoice && !dueDate) delete input.dueDate;
    if (hasPayments) delete (input as Partial<InvoiceInput>).items;
    try {
      const res = await save.mutateAsync(input);
      onSaved?.(res.invoice);
      onClose();
    } catch {
      /* shown below */
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={invoice ? t('billing.editInvoice', { number: invoice.number }) : t('billing.newInvoice')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="invoice-form" loading={save.isPending} disabled={!patient}>
            {invoice ? t('common.save') : t('billing.issue')}
          </Button>
        </>
      }
    >
      <form id="invoice-form" onSubmit={submit} className="space-y-5" noValidate>
        {save.isError && <Alert variant="error">{errorMessage(t, save.error)}</Alert>}

        {fixedPatient || invoice ? (
          patient && <p className="text-sm text-slate-600">{t('billing.forPatient', { name: fullName(patient) })}</p>
        ) : (
          <PatientPicker value={picked} onChange={setPicked} />
        )}

        {!invoice && patient && unbilled.data && unbilled.data.items.length > 0 && (
          <fieldset className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
            <legend className="sr-only">{t('billing.unbilledSessions')}</legend>
            <p className="mb-1 text-sm font-medium text-slate-900">{t('billing.unbilledSessions')}</p>
            <p className="mb-3 text-xs text-slate-500">
              {price ? t('billing.unbilledHelp', { price: formatMoney(price, lang) }) : t('billing.noDefaultPrice')}
            </p>
            <div className="mb-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => unbilled.data!.items.filter((s) => !lines.some((l) => l.sessionId === s.id)).forEach((s) => toggleSession(s, true))}
              >
                {t('billing.addAllSessions', { count: unbilled.data.items.length })}
              </Button>
            </div>
            <div className="max-h-48 space-y-2 overflow-y-auto">
              {unbilled.data.items.map((s) => (
                <Checkbox
                  key={s.id}
                  label={<span className="inline-block first-letter:uppercase">{fmtDateTime(s.date, tz, lang)}</span>}
                  checked={lines.some((l) => l.sessionId === s.id)}
                  onChange={(e) => toggleSession(s, e.target.checked)}
                />
              ))}
            </div>
          </fieldset>
        )}

        <fieldset className="space-y-3" disabled={hasPayments}>
          <legend className="mb-1 text-sm font-medium text-slate-700">{t('billing.lines')}</legend>
          {hasPayments && <p className="text-xs text-slate-500">{t('billing.linesFrozen')}</p>}
          {lines.map((l, i) => {
            const p = parsed[i]!;
            return (
              <div key={l.key} className="grid grid-cols-[1fr_auto] gap-2 rounded-xl p-3 ring-1 ring-slate-200 sm:grid-cols-[1fr_5rem_8rem_auto] sm:items-end">
                <TextField
                  wrapperClassName="col-span-2 sm:col-span-1"
                  label={t('billing.description')}
                  value={l.description}
                  maxLength={200}
                  onChange={(e) => setLine(l.key, { description: e.target.value })}
                  error={submitted && !l.description.trim() ? t('validation.REQUIRED') : undefined}
                />
                <TextField
                  label={t('billing.quantity')}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={1000}
                  value={l.quantity}
                  onChange={(e) => setLine(l.key, { quantity: e.target.value })}
                  error={submitted && (!p.qty || p.qty < 1) ? t('validation.INVALID') : undefined}
                />
                <TextField
                  label={t('billing.unitPriceTnd')}
                  inputMode="decimal"
                  dir="ltr"
                  value={l.unitPrice}
                  placeholder="35"
                  onChange={(e) => setLine(l.key, { unitPrice: e.target.value })}
                  error={submitted && p.price === null ? t('validation.INVALID_AMOUNT') : undefined}
                />
                <button
                  type="button"
                  onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                  className="mb-1 self-end justify-self-end rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                  aria-label={t('billing.removeLine')}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            );
          })}
          {submitted && !lines.length && <p className="text-xs font-medium text-red-600" role="alert">{t('errors.ITEMS_REQUIRED')}</p>}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setLines((ls) => [...ls, { key: key(), description: '', quantity: '1', unitPrice: price ? moneyInput(price) : '' }])}
          >
            <Plus className="size-4" aria-hidden />
            {t('billing.addLine')}
          </Button>
        </fieldset>

        <div className="flex items-center justify-between rounded-xl bg-brand-50 px-4 py-3 text-brand-900">
          <span className="text-sm font-medium">{t('billing.total')}</span>
          <span className="text-lg font-bold tabular-nums">{formatMoney(total, lang)}</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={t('billing.issueDate')} type="date" optional={!invoice} hint={!invoice ? t('billing.issueDateHint') : undefined} value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
          <TextField label={t('billing.dueDate')} type="date" optional value={dueDate} min={issueDate || undefined} onChange={(e) => setDueDate(e.target.value)} />
        </div>
        <TextArea label={t('billing.notes')} hint={t('billing.notesHint')} optional maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </form>
    </Modal>
  );
}
