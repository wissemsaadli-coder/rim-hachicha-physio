import { ChevronRight, Images, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Card, PageHeader } from '../../components/ui/Card';
import { PageLoader } from '../../components/ui/Spinner';
import { useAdminPages } from '../../features/content/api';
import { pageIcon } from '../../features/content/icons';
import { pageText } from '../../features/content/localize';
import { MediaThumb } from '../../features/content/MediaPicker';
import { cn } from '../../lib/cn';
import { errorMessage } from '../../lib/errors';
import type { PageKind } from '../../lib/types';

const linkButton = 'inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium';

export function ContentListPage() {
  const { t, i18n } = useTranslation();
  const [kind, setKind] = useState<PageKind>('condition');
  const { data, isLoading, isError, error } = useAdminPages();
  const pages = (data ?? []).filter((p) => p.kind === kind);

  return (
    <>
      <PageHeader
        title={t('content.title')}
        description={t('content.intro')}
        actions={
          <>
            <Link to="/app/media" className={cn(linkButton, 'bg-white text-slate-700 ring-1 ring-slate-300 ring-inset hover:bg-slate-50')}>
              <Images className="size-4" aria-hidden />
              {t('content.mediaLibrary')}
            </Link>
            <Link to={`/app/content/new?kind=${kind}`} className={cn(linkButton, 'bg-brand-700 text-white shadow-sm hover:bg-brand-800')}>
              <Plus className="size-4" aria-hidden />
              {kind === 'condition' ? t('content.newCondition') : t('content.newService')}
            </Link>
          </>
        }
      />

      <div role="tablist" aria-label={t('content.title')} className="mb-4 inline-flex rounded-lg bg-slate-100 p-1">
        {(['condition', 'service'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => setKind(k)}
            className={cn('rounded-md px-4 py-1.5 text-sm font-medium', kind === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900')}
          >
            {t(`content.kind.${k}`)}
          </button>
        ))}
      </div>

      {isLoading ? (
        <PageLoader />
      ) : isError ? (
        <Alert variant="error">{errorMessage(t, error)}</Alert>
      ) : (
        <Card role="tabpanel">
          {pages.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">{t('content.empty')}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {pages.map((p) => {
                const text = pageText(p, i18n.language);
                const Icon = pageIcon(p.icon);
                const missing = (['ar', 'en'] as const).filter((l) => !p.text[l]?.title);
                return (
                  <li key={p.id}>
                    <Link to={`/app/content/${p.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50 sm:px-6">
                      {p.coverImage ? (
                        <MediaThumb media={p.coverImage} className="size-12 shrink-0 rounded-lg" />
                      ) : (
                        <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700" aria-hidden>
                          <Icon className="size-6" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-slate-900">{text.title}</p>
                        <p className="truncate text-xs text-slate-500">
                          <bdi dir="ltr">/{p.kind === 'service' ? 'services' : 'conditions'}/{p.slug}</bdi>
                        </p>
                      </div>
                      {missing.length > 0 && (
                        <span className="hidden sm:inline">
                          <Badge tone="amber">{t('content.missingLangs', { langs: missing.map((l) => l.toUpperCase()).join(', ') })}</Badge>
                        </span>
                      )}
                      <Badge tone={p.published ? 'green' : 'gray'}>{p.published ? t('content.published') : t('content.draft')}</Badge>
                      <ChevronRight className="size-4 text-slate-400 rtl:-scale-x-100" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
