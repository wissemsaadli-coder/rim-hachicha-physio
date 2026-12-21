import { ArrowLeft, CalendarCheck, Phone } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Modal } from '../../components/ui/Modal';
import { PageLoader } from '../../components/ui/Spinner';
import { PageCard } from '../../components/public/PageCard';
import { VideoEmbed } from '../../components/public/VideoEmbed';
import { useBookingLink } from '../../features/clinic/brand';
import { useClinicInfo, usePublicPage, usePublicPages } from '../../features/content/api';
import { pageIcon } from '../../features/content/icons';
import { localized, pageText } from '../../features/content/localize';
import { RichText } from '../../features/content/RichText';
import { mediaUrl } from '../../lib/api';
import type { MediaItem, PageKind } from '../../lib/types';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { NotFoundPage } from './NotFoundPage';

/** One condition or service page: text, pictures, videos and a way to book. */
export function ContentPageView({ kind }: { kind: PageKind }) {
  const { slug = '' } = useParams();
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { data: page, isLoading, isError } = usePublicPage(slug);
  const { data: others } = usePublicPages(kind);
  const { data: clinic } = useClinicInfo();
  const booking = useBookingLink();
  const [zoomed, setZoomed] = useState<{ media: MediaItem; caption: string } | null>(null);
  const text = page ? pageText(page, i18n.language) : null;
  useDocumentTitle(text?.title, text?.summary);

  if (isLoading) return <PageLoader />;
  if (isError || !page || !text || page.kind !== kind) return <NotFoundPage />;

  const lang = i18n.language;
  const Icon = pageIcon(page.icon);
  const listPath = kind === 'condition' ? '/conditions' : '/#services';
  const related = (others ?? []).filter((p) => p.id !== page.id).slice(0, 3);

  return (
    <article>
      <header className="bg-gradient-to-b from-brand-50 to-white">
        <div className="mx-auto max-w-6xl px-4 pt-8 pb-10 sm:px-6 md:pt-12">
          <Link to={listPath} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-700">
            <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />
            {kind === 'condition' ? t('site.conditionsTitle') : t('home.servicesTitle')}
          </Link>
          <div className="mt-6 grid items-center gap-8 md:grid-cols-5" lang={text.lang} dir={text.lang === 'ar' ? 'rtl' : undefined}>
            <div className="md:col-span-3">
              <span className="mb-4 flex size-12 items-center justify-center rounded-xl bg-white text-brand-700 shadow-sm ring-1 ring-brand-100" aria-hidden>
                <Icon className="size-6" />
              </span>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{text.title}</h1>
              {text.summary && <p className="mt-4 text-lg text-slate-600">{text.summary}</p>}
            </div>
            {page.coverImage && (
              <img
                src={mediaUrl(page.coverImage.url)}
                alt={localized(page.coverImage.alt, lang)}
                className="aspect-[4/3] w-full rounded-3xl object-cover shadow-sm md:col-span-2"
              />
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-16 sm:px-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          {text.body && <RichText text={text.body} className="text-slate-700" />}

          {page.videos && page.videos.length > 0 && (
            <section className="mt-10" aria-labelledby="videos-title">
              <h2 id="videos-title" className="mb-4 text-xl font-bold text-slate-900">{t('site.videos')}</h2>
              <div className="grid gap-6">
                {page.videos.map((v) => (
                  <VideoEmbed key={v.id} video={v} />
                ))}
              </div>
            </section>
          )}

          {page.gallery && page.gallery.length > 0 && (
            <section className="mt-10" aria-labelledby="gallery-title">
              <h2 id="gallery-title" className="mb-4 text-xl font-bold text-slate-900">{t('site.gallery')}</h2>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {page.gallery.map((g) => {
                  const caption = localized(g.caption, lang) || localized(g.media.alt, lang);
                  return (
                    <li key={g.id}>
                      <button
                        type="button"
                        onClick={() => setZoomed({ media: g.media, caption })}
                        className="block w-full overflow-hidden rounded-xl ring-1 ring-slate-200"
                        aria-label={caption ? t('site.enlargeNamed', { name: caption }) : t('site.enlarge')}
                      >
                        <img src={mediaUrl(g.media.url)} alt={caption} loading="lazy" decoding="async" className="aspect-square w-full object-cover transition hover:scale-105" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <p className="mt-10 rounded-xl bg-slate-50 p-4 text-xs text-slate-500">{t('site.disclaimer')}</p>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl bg-brand-700 p-6 text-white shadow-sm">
            <p className="text-lg font-semibold">{t('site.bookTitle')}</p>
            <p className="mt-1 text-sm text-brand-100">{t(clinic?.allowSignup && !user ? 'site.bookTextSignup' : 'site.bookText')}</p>
            <Link
              {...booking}
              className="mt-4 inline-flex h-11 items-center gap-2 rounded-lg bg-white px-5 font-medium text-brand-800 hover:bg-brand-50"
            >
              <CalendarCheck className="size-4" aria-hidden />
              {t('site.bookCta')}
            </Link>
          </div>
          {clinic?.phone && (
            <a href={`tel:${clinic.phone.replace(/\s/g, '')}`} className="flex items-center gap-3 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 hover:ring-brand-300">
              <Phone className="size-5 text-brand-700" aria-hidden />
              <span>
                <span className="block text-sm text-slate-500">{t('site.callUs')}</span>
                <bdi dir="ltr" className="font-semibold text-slate-900">{clinic.phone}</bdi>
              </span>
            </a>
          )}
        </aside>
      </div>

      {related.length > 0 && (
        <section className="border-t border-slate-100 bg-slate-50 py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="mb-6 text-2xl font-bold text-slate-900">{kind === 'condition' ? t('site.otherConditions') : t('site.otherServices')}</h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((p) => (
                <PageCard key={p.id} page={p} />
              ))}
            </div>
          </div>
        </section>
      )}

      <Modal open={zoomed !== null} onClose={() => setZoomed(null)} title={zoomed?.caption || text.title} size="lg">
        {zoomed && <img src={mediaUrl(zoomed.media.url)} alt={zoomed.caption} className="w-full rounded-lg" />}
      </Modal>
    </article>
  );
}
