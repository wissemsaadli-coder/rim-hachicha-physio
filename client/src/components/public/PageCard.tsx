import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { pageIcon } from '../../features/content/icons';
import { localized, pageText } from '../../features/content/localize';
import { mediaUrl } from '../../lib/api';
import type { ContentPage } from '../../lib/types';

export function pagePath(page: Pick<ContentPage, 'kind' | 'slug'>) {
  return `/${page.kind === 'service' ? 'services' : 'conditions'}/${page.slug}`;
}

/** A condition or service as a card linking to its page. */
export function PageCard({ page }: { page: ContentPage }) {
  const { t, i18n } = useTranslation();
  const text = pageText(page, i18n.language);
  const Icon = pageIcon(page.icon);
  return (
    <Link
      to={pagePath(page)}
      className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2"
    >
      {page.coverImage ? (
        <img
          src={mediaUrl(page.coverImage.url)}
          alt={localized(page.coverImage.alt, i18n.language)}
          loading="lazy"
          decoding="async"
          className="aspect-[16/9] w-full object-cover"
        />
      ) : (
        <div className="flex aspect-[16/9] items-center justify-center bg-gradient-to-br from-brand-100 via-brand-50 to-white" aria-hidden>
          <Icon className="size-12 text-brand-700" />
        </div>
      )}
      <div className="flex flex-1 flex-col p-5" lang={text.lang} dir={text.lang === 'ar' ? 'rtl' : undefined}>
        <h3 className="font-semibold text-slate-900">{text.title}</h3>
        {text.summary && <p className="mt-2 flex-1 text-sm text-slate-600">{text.summary}</p>}
        <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700">
          {t('site.readMore')}
          <ArrowRight className="size-4 transition group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" aria-hidden />
        </span>
      </div>
    </Link>
  );
}
