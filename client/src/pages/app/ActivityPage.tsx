import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, PageHeader } from '../../components/ui/Card';
import { Spinner } from '../../components/ui/Spinner';
import { useSettings } from '../../features/schedule/api';
import { AUDIT_CATEGORIES, useAuditActors, useAuditLog, type AuditCategory, type AuditEntry } from '../../features/stats/api';
import { inZone } from '../../lib/datetime';
import { errorMessage } from '../../lib/errors';
import { fullName } from '../../lib/format';
import { formatMoney } from '../../lib/money';

const filterClass = 'h-10 rounded-lg border-0 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-600';
const PAGE_SIZE = 50;

/** Where an entry leads, if the viewer may open it. */
function useEntryLink() {
  const { can, user } = useAuth();
  return (e: AuditEntry): string | null => {
    if (e.targetType === 'Invoice' && e.targetId && can('billing.read')) return `/app/billing/${e.targetId}`;
    if (e.targetType === 'ContentPage' && e.targetId && !e.action.endsWith('deleted') && can('content.write')) return `/app/content/${e.targetId}`;
    if (e.targetType === 'User' && e.targetId && !e.patient && user?.role === 'admin') return `/app/team/${e.targetId}`;
    return null;
  };
}

function ActivityRow({ entry, timezone }: { entry: AuditEntry; timezone: string }) {
  const { t, i18n } = useTranslation();
  const { can } = useAuth();
  const linkFor = useEntryLink();
  const lang = i18n.language;
  const m = entry.metadata;
  const key = `activity.actions.${entry.action.replace(/\./g, '_')}`;
  const label = t(key, {
    number: typeof m.number === 'string' ? m.number : '',
    amount: typeof m.amount === 'number' ? formatMoney(m.amount, lang) : '',
    slug: typeof m.slug === 'string' ? m.slug : '',
    role: typeof m.role === 'string' ? t(`roles.${m.role}`) : '',
    defaultValue: entry.action,
  });
  const when = inZone(entry.createdAt, timezone, lang);
  const link = linkFor(entry);

  return (
    <li className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:gap-4 sm:px-6">
      <time dateTime={entry.createdAt} className="w-36 shrink-0 text-xs tabular-nums text-slate-500 sm:pt-0.5">
        {when.toLocaleString({ day: 'numeric', month: 'short', year: 'numeric' })} · {when.toLocaleString({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}
      </time>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-slate-900">
          {link ? (
            <Link to={link} className="font-medium text-brand-700 hover:underline">
              {label}
            </Link>
          ) : (
            <span className="font-medium">{label}</span>
          )}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span>
            {t('activity.by')}{' '}
            <span className="text-slate-700">{entry.actor ? fullName(entry.actor) : t('activity.unknownActor')}</span>
            {entry.actor && entry.actor.role !== 'client' && <span className="ms-1">({t(`roles.${entry.actor.role}`)})</span>}
          </span>
          {entry.patient && entry.patient.id !== entry.actor?.id && (
            <span>
              {t('activity.patient')}{' '}
              {can('patients.read') ? (
                <Link to={`/app/clients/${entry.patient.id}`} className="text-brand-700 hover:underline">
                  {fullName(entry.patient)}
                </Link>
              ) : (
                <span className="text-slate-700">{fullName(entry.patient)}</span>
              )}
            </span>
          )}
          {entry.action.startsWith('auth.') && entry.ip && <span dir="ltr">IP {entry.ip}</span>}
        </p>
      </div>
      {entry.action.startsWith('auth.') && entry.action !== 'auth.login' && entry.action !== 'auth.password_changed' && <Badge tone="red">{t('activity.security')}</Badge>}
    </li>
  );
}

export function ActivityPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { data: settings } = useSettings();
  const actors = useAuditActors();

  const page = Math.max(1, Number(params.get('page')) || 1);
  const category = (AUDIT_CATEGORIES as readonly string[]).includes(params.get('category') ?? '') ? (params.get('category') as AuditCategory) : '';
  const actor = params.get('actor') ?? '';
  const patient = params.get('patient') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';

  // Filters live in the address so a filtered view can be bookmarked or shared within the team.
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next, { replace: true });
  };

  const { data, isLoading, isFetching, isError, error } = useAuditLog({ page, limit: PAGE_SIZE, category, actor, patient, from, to });
  const filtered = Boolean(category || actor || patient || from || to);
  const patientName = patient ? data?.items.find((i) => i.patient?.id === patient)?.patient ?? data?.items.find((i) => i.actor?.id === patient)?.actor : undefined;

  return (
    <>
      <PageHeader title={t('activity.title')} description={t('activity.intro')} />
      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 p-4 sm:px-6">
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            {t('activity.category')}
            <select value={category} onChange={(e) => update({ category: e.target.value })} className={filterClass}>
              <option value="">{t('common.all')}</option>
              {AUDIT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`activity.categories.${c}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            {t('activity.author')}
            <select value={actor} onChange={(e) => update({ actor: e.target.value })} className={filterClass}>
              <option value="">{t('activity.anyone')}</option>
              {actors.data?.items.map((a) => (
                <option key={a.id} value={a.id}>
                  {fullName(a)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            {t('billing.from')}
            <input type="date" value={from} max={to || undefined} onChange={(e) => update({ from: e.target.value })} className={filterClass} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            {t('billing.to')}
            <input type="date" value={to} min={from || undefined} onChange={(e) => update({ to: e.target.value })} className={filterClass} />
          </label>
          {patient && (
            <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 ps-3 pe-1 text-sm text-brand-800">
              {t('activity.patient')} {patientName ? fullName(patientName) : t('activity.thisPatient')}
              <button type="button" onClick={() => update({ patient: '' })} className="rounded-full p-1 hover:bg-brand-100" aria-label={t('activity.removePatientFilter')}>
                <X className="size-3.5" aria-hidden />
              </button>
            </span>
          )}
          {filtered && (
            <Button variant="ghost" size="sm" className="mb-1" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
              {t('billing.clearFilters')}
            </Button>
          )}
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
          <p className="p-10 text-center text-sm text-slate-500">{filtered ? t('common.noResults') : t('activity.empty')}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data?.items.map((e) => <ActivityRow key={e.id} entry={e} timezone={settings.timezone} />)}
          </ul>
        )}

        {data && data.pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm sm:px-6">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>
              <ChevronLeft className="size-4 rtl:-scale-x-100" aria-hidden />
              {t('common.previous')}
            </Button>
            <span className="text-slate-500">{t('common.pageOf', { page: data.page, pages: data.pages })}</span>
            <Button variant="secondary" size="sm" disabled={page >= data.pages} onClick={() => update({ page: String(page + 1) })}>
              {t('common.next')}
              <ChevronRight className="size-4 rtl:-scale-x-100" aria-hidden />
            </Button>
          </div>
        )}
      </Card>
    </>
  );
}
