import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { PageLoader } from '../../components/ui/Spinner';
import { PageCard } from '../../components/public/PageCard';
import { usePublicPages } from '../../features/content/api';
import { errorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../lib/useDocumentTitle';

export function ConditionsPage() {
  const { t } = useTranslation();
  const { data, isLoading, isError, error } = usePublicPages('condition');
  useDocumentTitle(t('site.conditionsTitle'), t('site.conditionsIntro'));
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{t('site.conditionsTitle')}</h1>
        <p className="mt-3 text-slate-600">{t('site.conditionsIntro')}</p>
      </div>
      <div className="mt-10">
        {isLoading ? (
          <PageLoader />
        ) : isError ? (
          <Alert variant="error">{errorMessage(t, error)}</Alert>
        ) : !data?.length ? (
          <p className="text-slate-500">{t('site.noConditions')}</p>
        ) : (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.map((p) => (
              <li key={p.id}>
                <PageCard page={p} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
