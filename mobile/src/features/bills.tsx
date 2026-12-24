import { formatDay, fullName } from '@shared/format';
import { formatMoney, moneyInput, parseMoney } from '@shared/money';
import type { Invoice, PaymentMethod } from '@shared/types';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { errorMessage } from '@/lib/errors';
import { useBrand } from '@/session/ClinicContext';
import { Button, Choice, Field } from '@/ui/controls';
import { Alert, Card, Loaded, Row, Rows, SectionTitle, Sheet } from '@/ui/layout';
import { C } from '@/ui/theme';
import { Txt, ltr, own } from '@/ui/Txt';
import { InvoiceBadge } from './badges';
import { useAddPayment, useClock, useInvoice } from './data';

export function BillRows({ items, onOpen, showPatient }: { items: Invoice[]; onOpen: (id: string) => void; showPatient?: boolean }) {
  const { t } = useTranslation();
  const { lang } = useClock();
  return (
    <Card flush>
      <Rows>
        {items.map((inv) => {
          const patient = showPatient && typeof inv.patient === 'object' ? fullName(inv.patient) : null;
          const meta = `${ltr(inv.number)} · ${formatDay(inv.issueDate, lang)}`;
          return (
            <Row
              key={inv.id}
              title={patient ?? formatMoney(inv.total, lang)}
              subtitle={[meta, patient ? formatMoney(inv.total, lang) : null, inv.status === 'partially_paid' ? t('billing.leftToPay', { amount: formatMoney(inv.balance, lang) }) : null].filter(Boolean).join('\n')}
              end={<InvoiceBadge status={inv.status} />}
              onPress={() => onOpen(inv.id)}
            />
          );
        })}
      </Rows>
    </Card>
  );
}

function Line({ label, value, strong, color }: { label: string; value: string; strong?: boolean; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Txt variant={strong ? 'strong' : 'body'} color={color} style={{ flexShrink: 1 }}>
        {label}
      </Txt>
      <Txt variant={strong ? 'strong' : 'body'} color={color}>
        {value}
      </Txt>
    </View>
  );
}

/** One bill: its lines, what was paid and what is left. The team can record a payment. */
export function BillView({ id, mine, action }: { id: string; mine: boolean; action?: (invoice: Invoice) => ReactNode }) {
  const { t } = useTranslation();
  const { lang } = useClock();
  const { name } = useBrand();
  const query = useInvoice(id, mine);
  const money = (m: number) => formatMoney(m, lang);
  return (
    <Loaded query={query}>
      {({ invoice, patient }) => {
        const who = patient ?? (typeof invoice.patient === 'object' ? invoice.patient : null);
        const cancelled = invoice.status === 'cancelled';
        return (
          <>
            <Card>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Txt variant="heading">{t('billing.invoiceNumber', { number: ltr(invoice.number) })}</Txt>
                  <Txt variant="small">{t('billing.issuedOn', { date: formatDay(invoice.issueDate, lang, 'long') })}</Txt>
                  {invoice.dueDate && !cancelled ? <Txt variant="small">{t('billing.dueOn', { date: formatDay(invoice.dueDate, lang, 'long') })}</Txt> : null}
                </View>
                <InvoiceBadge status={invoice.status} />
              </View>
              <Txt>{mine ? name : who ? fullName(who) : ''}</Txt>
              {cancelled && invoice.cancelReason ? <Alert tone="info">{own(invoice.cancelReason)}</Alert> : null}
            </Card>
            <Card>
              {invoice.items.map((item) => (
                <Line key={item.id} label={item.quantity > 1 ? `${own(item.description)} ${ltr(`× ${item.quantity}`)}` : own(item.description)} value={money(item.quantity * item.unitPrice)} />
              ))}
              <View style={{ height: 1, backgroundColor: C.line }} />
              <Line strong label={t('billing.total')} value={money(invoice.total)} />
              <Line label={t('billing.paid')} value={money(invoice.paid)} />
              {cancelled ? null : <Line strong color={invoice.balance > 0 ? C.red : C.green} label={t('billing.balance')} value={money(invoice.balance)} />}
            </Card>
            {invoice.notes ? (
              <Card>
                <Txt>{own(invoice.notes)}</Txt>
              </Card>
            ) : null}
            {action?.(invoice)}
            <SectionTitle>{t('billing.payments')}</SectionTitle>
            <Card>
              {invoice.payments.length === 0 ? <Txt color={C.muted}>{t('billing.noPayments')}</Txt> : null}
              {invoice.payments.map((p) => (
                <Line key={p.id} label={`${formatDay(p.date, lang)} · ${t(`billing.method.${p.method}`)}`} value={money(p.amount)} />
              ))}
            </Card>
          </>
        );
      }}
    </Loaded>
  );
}

const METHODS: PaymentMethod[] = ['cash', 'card', 'cheque', 'transfer', 'other'];

/** Mounted each time it opens, so it starts from the balance of the moment. */
export function PaymentSheet({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const { t } = useTranslation();
  const { lang } = useClock();
  const add = useAddPayment(invoice.id);
  const [amount, setAmount] = useState(moneyInput(invoice.balance));
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [reference, setReference] = useState('');
  const [tried, setTried] = useState(false);
  const millimes = parseMoney(amount);
  const problem = millimes === null || millimes < 1 ? 'INVALID_AMOUNT' : millimes > invoice.balance ? 'AMOUNT_OVER_BALANCE' : null;

  const submit = async () => {
    setTried(true);
    if (problem || millimes === null) return;
    try {
      await add.mutateAsync({ amount: millimes, method, reference: reference.trim() || undefined });
      onClose();
    } catch {
      /* shown below */
    }
  };

  return (
    <Sheet open onClose={onClose} title={t('billing.recordPayment')} footer={<Button title={t('common.save')} loading={add.isPending} onPress={() => void submit()} />}>
      {add.isError ? <Alert tone="error">{errorMessage(t, add.error)}</Alert> : null}
      <Txt>{t('billing.balanceDue', { amount: formatMoney(invoice.balance, lang) })}</Txt>
      <Field label={t('billing.amountTnd')} latin inputMode="decimal" value={amount} onChangeText={setAmount} error={tried && problem ? t(`validation.${problem}`) : undefined} />
      <Choice label={t('billing.paymentMethod')} options={METHODS.map((m) => ({ value: m, label: t(`billing.method.${m}`) }))} value={method} onChange={setMethod} />
      {method === 'cheque' || method === 'transfer' ? <Field label={t('billing.reference')} hint={t('billing.referenceHint')} optional latin maxLength={100} value={reference} onChangeText={setReference} /> : null}
    </Sheet>
  );
}
