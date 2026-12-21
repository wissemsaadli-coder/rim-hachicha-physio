import { Activity, ArrowRight, Bone, Brain, CalendarCheck, ClipboardList, Dumbbell, Mail, MapPin, Phone, Receipt, Stethoscope } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageCard, pagePath } from '../../components/public/PageCard';
import { useBookingLink } from '../../features/clinic/brand';
import { useClinicInfo, usePublicPages } from '../../features/content/api';
import { pageIcon } from '../../features/content/icons';
import { pageText } from '../../features/content/localize';
import { useDocumentTitle } from '../../lib/useDocumentTitle';

const builtInServices = [
  { key: 'postOp', icon: Bone },
  { key: 'sports', icon: Dumbbell },
  { key: 'spine', icon: Activity },
  { key: 'neuro', icon: Brain },
] as const;

const features = [
  { key: 'plan', icon: ClipboardList },
  { key: 'booking', icon: CalendarCheck },
  { key: 'history', icon: Receipt },
] as const;

export function HomePage() {
  const { t, i18n } = useTranslation();
  const { data: servicePages } = usePublicPages('service');
  const { data: conditions } = usePublicPages('condition');
  const { data: clinic } = useClinicInfo();
  const booking = useBookingLink();
  useDocumentTitle(undefined, t('home.heroText'));
  // Services written by the clinic replace the built-in ones once published.
  const services = servicePages?.length
    ? servicePages.map((p) => {
        const text = pageText(p, i18n.language);
        return { key: p.id, icon: pageIcon(p.icon), title: text.title, text: text.summary ?? '', to: pagePath(p) };
      })
    : builtInServices.map((s) => ({ key: s.key, icon: s.icon, title: t(`home.service.${s.key}.title`), text: t(`home.service.${s.key}.text`), to: undefined }));
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-b from-brand-50 to-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 md:grid-cols-2 md:py-24">
          <div>
            <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-sm font-medium text-brand-800 shadow-sm ring-1 ring-brand-100">
              <Stethoscope className="size-4" aria-hidden />
              {t('home.heroEyebrow')}
            </p>
            <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">{t('home.heroTitle')}</h1>
            <p className="mt-5 max-w-xl text-lg text-slate-600">{t('home.heroText')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link {...booking} className="inline-flex h-12 items-center gap-2 rounded-lg bg-brand-700 px-6 font-medium text-white shadow-sm hover:bg-brand-800">
                {t('site.bookCta')}
                <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
              </Link>
              <a href="#services" className="inline-flex h-12 items-center rounded-lg bg-white px-6 font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">
                {t('home.ctaServices')}
              </a>
            </div>
          </div>
          <div className="relative hidden md:block" aria-hidden>
            <div className="aspect-square rounded-[2.5rem] bg-gradient-to-br from-brand-200 via-brand-100 to-white p-10 shadow-inner">
              <div className="grid h-full grid-cols-2 gap-4">
                {services.slice(0, 4).map(({ key, icon: Icon, title }) => (
                  <div key={key} className="flex flex-col items-center justify-center gap-3 rounded-3xl bg-white/80 p-4 text-center shadow-sm">
                    <Icon className="size-10 text-brand-700" />
                    <span className="text-sm font-semibold text-slate-700">{title}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="services" className="scroll-mt-20 py-16 md:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900">{t('home.servicesTitle')}</h2>
            <p className="mt-3 text-slate-600">{t('home.servicesIntro')}</p>
          </div>
          <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {services.map(({ key, icon: Icon, title, text, to }) => {
              const content = (
                <>
                  <span className="flex size-12 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <Icon className="size-6" aria-hidden />
                  </span>
                  <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
                  <p className="mt-2 text-sm text-slate-600">{text}</p>
                </>
              );
              const box = 'block h-full rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-md';
              return (
                <li key={key}>
                  {to ? (
                    <Link to={to} className={box}>
                      {content}
                    </Link>
                  ) : (
                    <div className={box}>{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {conditions && conditions.length > 0 && (
        <section className="bg-slate-50 py-16 md:py-20" aria-labelledby="conditions-title">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <h2 id="conditions-title" className="text-3xl font-bold tracking-tight text-slate-900">{t('site.conditionsTitle')}</h2>
                <p className="mt-3 text-slate-600">{t('site.conditionsIntro')}</p>
              </div>
              <Link to="/conditions" className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
                {t('site.allConditions')}
                <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
              </Link>
            </div>
            <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {conditions.slice(0, 6).map((p) => (
                <li key={p.id}>
                  <PageCard page={p} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="py-16 md:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-3xl font-bold tracking-tight text-slate-900">{t('home.whyTitle')}</h2>
          <ul className="mt-10 grid gap-6 md:grid-cols-3">
            {features.map(({ key, icon: Icon }) => (
              <li key={key} className="flex gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-700 text-white">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <h3 className="font-semibold text-slate-900">{t(`home.why.${key}.title`)}</h3>
                  <p className="mt-1 text-sm text-slate-600">{t(`home.why.${key}.text`)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="contact" className="scroll-mt-20 bg-brand-900 py-16 text-white md:py-20" aria-labelledby="contact-title">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 md:grid-cols-2">
          <div>
            <h2 id="contact-title" className="text-3xl font-bold tracking-tight">{t('site.contactTitle')}</h2>
            <p className="mt-3 text-brand-100">{t(clinic?.allowSignup ? 'site.contactTextSignup' : 'site.contactText')}</p>
            <Link {...booking} className="mt-6 inline-flex h-12 items-center gap-2 rounded-lg bg-white px-6 font-medium text-brand-900 hover:bg-brand-50">
              <CalendarCheck className="size-4" aria-hidden />
              {t('site.bookCta')}
            </Link>
          </div>
          <ul className="space-y-4 text-brand-50">
            {clinic?.address && (
              <li className="flex gap-3">
                <MapPin className="mt-0.5 size-5 shrink-0 text-brand-200" aria-hidden />
                <span className="whitespace-pre-line">
                  <span className="sr-only">{t('site.address')} : </span>
                  {clinic.address}
                </span>
              </li>
            )}
            {clinic?.phone && (
              <li className="flex gap-3">
                <Phone className="mt-0.5 size-5 shrink-0 text-brand-200" aria-hidden />
                <a href={`tel:${clinic.phone.replace(/\s/g, '')}`} className="hover:underline">
                  <span className="sr-only">{t('site.phone')} : </span>
                  <bdi dir="ltr">{clinic.phone}</bdi>
                </a>
              </li>
            )}
            {clinic?.email && (
              <li className="flex gap-3">
                <Mail className="mt-0.5 size-5 shrink-0 text-brand-200" aria-hidden />
                <a href={`mailto:${clinic.email}`} className="hover:underline">
                  <bdi dir="ltr">{clinic.email}</bdi>
                </a>
              </li>
            )}
          </ul>
        </div>
      </section>
    </>
  );
}
