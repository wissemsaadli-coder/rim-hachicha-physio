import { ChevronLeft, ChevronRight, Mail, MessageCircle, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { Spinner } from '../../components/ui/Spinner';
import { inZone } from '../../lib/datetime';
import { errorMessage } from '../../lib/errors';
import { fullName } from '../../lib/format';
import { useSettings } from '../schedule/api';
import { MESSAGE_STATUSES, eventKey, useMessageLog, useRetryMessage, type Channel, type MessageStatus, type OutboundMessage } from './api';

const filterClass = 'h-10 rounded-lg border-0 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-600';
const PAGE_SIZE = 20;
const STATUS_TONE: Record<MessageStatus, 'green' | 'red' | 'amber' | 'gray' | 'brand'> = {
  sent: 'green',
  failed: 'red',
  queued: 'amber',
  sending: 'brand',
  skipped: 'gray',
};

function LogRow({ m, timezone, maxAttempts }: { m: OutboundMessage; timezone: string; maxAttempts: number }) {
  const { t, i18n } = useTranslation();
  const retry = useRetryMessage();
  const when = inZone(m.createdAt, timezone, i18n.language);
  const Icon = m.channel === 'email' ? Mail : MessageCircle;
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:gap-4 sm:px-6">
      <time dateTime={m.createdAt} className="w-36 shrink-0 text-xs tabular-nums text-slate-500 sm:pt-0.5">
        {when.toLocaleString({ day: 'numeric', month: 'short' })} · {when.toLocaleString({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}
      </time>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm text-slate-900">
          <Icon className="size-4 shrink-0 text-slate-500" aria-label={t(`messaging.channels.${m.channel}`)} role="img" />
          <span className="font-medium">{t(`messaging.events.${eventKey(m.event)}`)}</span>
          <Badge tone={STATUS_TONE[m.status]}>{t(`messaging.statuses.${m.status}`)}</Badge>
        </p>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500">
          {m.recipient && m.recipient.role === 'client' ? (
            <Link to={`/app/clients/${m.recipient.id}`} className="text-brand-700 hover:underline">
              {fullName(m.recipient)}
            </Link>
          ) : (
            m.recipient && <span className="text-slate-700">{fullName(m.recipient)}</span>
          )}
          <span dir="ltr" className="break-all">
            {m.channel === 'whatsapp' ? `+${m.to}` : m.to}
          </span>
          {m.attempts > 1 && <span>{t('messaging.log.attempts', { count: m.attempts, max: maxAttempts })}</span>}
          {m.nextAttemptAt && m.attempts > 0 && (
            <span>{t('messaging.log.nextAttempt', { time: inZone(m.nextAttemptAt, timezone, i18n.language).toLocaleString({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) })}</span>
          )}
        </p>
        {m.lastError && (
          <p className="mt-1 font-mono text-xs break-words text-red-700" dir="ltr">
            {m.lastError}
          </p>
        )}
        {retry.isError && <p className="mt-1 text-xs text-red-700">{errorMessage(t, retry.error)}</p>}
      </div>
      {m.status === 'failed' && m.event !== 'test' && (
        <Button variant="secondary" size="sm" loading={retry.isPending} onClick={() => retry.mutate(m.id)} className="self-start">
          <RotateCcw className="size-4" aria-hidden />
          {t('messaging.log.retry')}
        </Button>
      )}
    </li>
  );
}

/** Every message the clinic sent or tried to send, newest first. */
export function DeliveryLog() {
  const { t } = useTranslation();
  const { data: settings } = useSettings();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<MessageStatus | ''>('');
  const [channel, setChannel] = useState<Channel | ''>('');
  const { data, isLoading, isFetching, isError, error } = useMessageLog({ page, limit: PAGE_SIZE, status, channel });
  const counts = data?.last30Days ?? {};

  return (
    <Card>
      <CardHeader title={t('messaging.log.title')} description={t('messaging.log.intro')} />
      <dl className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 rtl:divide-x-reverse">
        {(['sent', 'queued', 'failed'] as const).map((s) => (
          <div key={s} className="px-4 py-3 sm:px-6">
            <dt className="text-xs text-slate-500">{t(`messaging.log.last30_${s}`)}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{(s === 'queued' ? (counts.queued ?? 0) + (counts.sending ?? 0) : counts[s]) ?? 0}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 p-4 sm:px-6">
        <label className="flex flex-col gap-1 text-sm text-slate-600">
          {t('messaging.log.status')}
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as MessageStatus | '');
              setPage(1);
            }}
            className={filterClass}
          >
            <option value="">{t('common.all')}</option>
            {MESSAGE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`messaging.statuses.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-slate-600">
          {t('messaging.log.channel')}
          <select
            value={channel}
            onChange={(e) => {
              setChannel(e.target.value as Channel | '');
              setPage(1);
            }}
            className={filterClass}
          >
            <option value="">{t('common.all')}</option>
            <option value="email">{t('messaging.channels.email')}</option>
            <option value="whatsapp">{t('messaging.channels.whatsapp')}</option>
          </select>
        </label>
        {isFetching && !isLoading && <Spinner className="mb-3 size-4 text-slate-400" />}
      </div>

      {isLoading || !settings ? (
        <div className="flex justify-center p-10 text-brand-700">
          <Spinner className="size-6" label={t('common.loading')} />
        </div>
      ) : isError ? (
        <div className="p-4">
          <Alert variant="error">{errorMessage(t, error)}</Alert>
        </div>
      ) : data && data.items.length === 0 ? (
        <p className="p-10 text-center text-sm text-slate-500">{status || channel ? t('common.noResults') : t('messaging.log.empty')}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {data?.items.map((m) => <LogRow key={m.id} m={m} timezone={settings.timezone} maxAttempts={data.maxAttempts} />)}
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
  );
}
