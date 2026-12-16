import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, Eye, ImagePlus, Link2, Pencil, Trash2, Video, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { Checkbox, SelectField, TextField } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { PageLoader } from '../../components/ui/Spinner';
import { TextArea } from '../../components/ui/TextArea';
import { pagePath } from '../../components/public/PageCard';
import { useAdminPage, useDeletePage, useSavePage, type PageInput } from '../../features/content/api';
import { PAGE_ICONS } from '../../features/content/icons';
import { MediaPicker, MediaThumb } from '../../features/content/MediaPicker';
import { RichText } from '../../features/content/RichText';
import { slugify } from '../../features/content/localize';
import { ApiError } from '../../lib/api';
import { cn } from '../../lib/cn';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { errorMessage, fieldMessage } from '../../lib/errors';
import type { ContentPage, LocalizedText, MediaItem, PageKind } from '../../lib/types';

const LANGS = ['fr', 'ar', 'en'] as const;
type Lang = (typeof LANGS)[number];
const LANG_NAMES: Record<Lang, string> = { fr: 'Français', ar: 'العربية', en: 'English' };

type TextDraft = { title: string; summary: string; body: string };
type GalleryDraft = { key: string; media: MediaItem; caption: LocalizedText };
type VideoDraft = { key: string; id?: string; url?: string; media?: MediaItem; title: LocalizedText; label: string };

let seq = 0;
const key = () => `k${++seq}`;

function videoLabel(v: NonNullable<ContentPage['videos']>[number]) {
  if (v.provider === 'youtube') return `https://youtu.be/${v.externalId}`;
  if (v.provider === 'vimeo') return `https://vimeo.com/${v.externalId}`;
  return v.media?.filename ?? '';
}

function initial(page: ContentPage | undefined, kind: PageKind) {
  const text = (l: Lang): TextDraft => ({ title: page?.text[l]?.title ?? '', summary: page?.text[l]?.summary ?? '', body: page?.text[l]?.body ?? '' });
  return {
    kind: page?.kind ?? kind,
    slug: page?.slug ?? '',
    order: String(page?.order ?? 0),
    icon: page?.icon ?? '',
    published: page?.published ?? false,
    text: { fr: text('fr'), ar: text('ar'), en: text('en') },
    cover: page?.coverImage ?? null,
    gallery: (page?.gallery ?? []).map<GalleryDraft>((g) => ({ key: key(), media: g.media, caption: g.caption ?? {} })),
    videos: (page?.videos ?? []).map<VideoDraft>((v) => ({
      key: key(),
      id: v.id,
      ...(v.provider === 'upload' ? { media: v.media } : { url: videoLabel(v) }),
      title: v.title ?? {},
      label: videoLabel(v),
    })),
  };
}

type Form = ReturnType<typeof initial>;

function move<T>(list: T[], index: number, delta: number): T[] {
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  if (item !== undefined) copy.splice(index + delta, 0, item);
  return copy;
}

function LocalizedInputs({ label, value, onChange, max }: { label: string; value: LocalizedText; onChange: (v: LocalizedText) => void; max: number }) {
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {LANGS.map((l) => (
        <TextField
          key={l}
          label={`${label} (${l.toUpperCase()})`}
          dir={l === 'ar' ? 'rtl' : 'ltr'}
          maxLength={max}
          optional
          value={value[l] ?? ''}
          onChange={(e) => onChange({ ...value, [l]: e.target.value })}
        />
      ))}
    </div>
  );
}

export function ContentEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const kindParam: PageKind = params.get('kind') === 'service' ? 'service' : 'condition';
  const { t } = useTranslation();
  const { data: page, isLoading, isError, error } = useAdminPage(id);
  useDocumentTitle(page ? page.text.fr?.title || t('content.untitled') : t('content.title'));
  if (id && isLoading) return <PageLoader />;
  if (id && (isError || !page)) return <Alert variant="error">{errorMessage(t, error)}</Alert>;
  return <Editor key={page?.id ?? 'new'} page={page} kind={kindParam} />;
}

function Editor({ page, kind }: { page?: ContentPage; kind: PageKind }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const save = useSavePage();
  const remove = useDeletePage();
  const [form, setForm] = useState<Form>(() => initial(page, kind));
  const [lang, setLang] = useState<Lang>('fr');
  const [preview, setPreview] = useState(false);
  const [slugTouched, setSlugTouched] = useState(Boolean(page));
  const [picker, setPicker] = useState<'cover' | 'gallery' | 'video' | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoUrlError, setVideoUrlError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!slugTouched) setForm((f) => ({ ...f, slug: slugify(f.text.fr.title) }));
  }, [form.text.fr.title, slugTouched]);

  const setText = (l: Lang, patch: Partial<TextDraft>) => {
    setSaved(false);
    setForm((f) => ({ ...f, text: { ...f.text, [l]: { ...f.text[l], ...patch } } }));
  };
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setSaved(false);
    setForm((f) => ({ ...f, [k]: v }));
  };

  const fieldErrors = save.error instanceof ApiError ? save.error.fieldErrors : {};
  const fe = (path: string) => fieldMessage(t, fieldErrors[path]);
  const langHasError = (l: Lang) => Object.keys(fieldErrors).some((p) => p.startsWith(`text.${l}`));

  const addVideoUrl = () => {
    const ok = /^(https?:\/\/)?(www\.|m\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com|player\.vimeo\.com)\//i.test(videoUrl.trim());
    if (!ok) {
      setVideoUrlError(t('validation.INVALID_VIDEO_URL'));
      return;
    }
    const url = /^https?:\/\//.test(videoUrl.trim()) ? videoUrl.trim() : `https://${videoUrl.trim()}`;
    set('videos', [...form.videos, { key: key(), url, title: {}, label: url }]);
    setVideoUrl('');
    setVideoUrlError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const text = (l: Lang) => {
      const d = form.text[l];
      if (!d.title.trim()) return null;
      return { title: d.title.trim(), summary: d.summary.trim() || undefined, body: d.body.trim() || undefined };
    };
    const input: Partial<PageInput> & { id?: string } = {
      id: page?.id,
      ...(page ? {} : { kind: form.kind }),
      slug: form.slug,
      order: Number(form.order) || 0,
      icon: form.icon || null,
      published: form.published,
      text: { fr: text('fr') ?? { title: '' }, ar: text('ar'), en: text('en') },
      coverImageId: form.cover?.id ?? null,
      gallery: form.gallery.map((g) => ({ mediaId: g.media.id, caption: g.caption })),
      videos: form.videos.map((v) => ({ ...(v.id ? { id: v.id } : {}), ...(v.media ? { mediaId: v.media.id } : { url: v.url }), title: v.title })),
    };
    try {
      const res = await save.mutateAsync(input);
      setSaved(true);
      if (!page) navigate(`/app/content/${res.page.id}`, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        const bad = LANGS.find((l) => Object.keys(err.fieldErrors).some((p) => p.startsWith(`text.${l}`)));
        if (bad) setLang(bad);
      }
    }
  };

  const current = form.text[lang];

  return (
    <form onSubmit={submit} noValidate>
      <Link to="/app/content" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-700">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />
        {t('content.title')}
      </Link>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900">
          {page ? form.text.fr.title || t('content.untitled') : form.kind === 'condition' ? t('content.newCondition') : t('content.newService')}
        </h1>
        <div className="flex flex-wrap gap-2">
          {page?.published && (
            <a href={pagePath(page)} target="_blank" rel="noopener" className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm font-medium text-slate-700 ring-1 ring-slate-300 ring-inset hover:bg-slate-50">
              <ExternalLink className="size-4" aria-hidden />
              {t('content.viewOnSite')}
            </a>
          )}
          {page && (
            <Button variant="secondary" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-4" aria-hidden />
              {t('common.delete')}
            </Button>
          )}
          <Button type="submit" loading={save.isPending}>
            {t('common.save')}
          </Button>
        </div>
      </div>

      {save.isError && (
        <Alert variant="error" className="mb-4">
          {errorMessage(t, save.error)}
        </Alert>
      )}
      {saved && !save.isPending && (
        <Alert variant="success" className="mb-4">
          {form.published ? t('content.savedPublished') : t('content.savedDraft')}
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
              <div role="tablist" aria-label={t('content.languages')} className="inline-flex rounded-lg bg-slate-100 p-1">
                {LANGS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    role="tab"
                    aria-selected={lang === l}
                    onClick={() => setLang(l)}
                    className={cn(
                      'rounded-md px-3 py-1.5 text-sm font-medium',
                      lang === l ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900',
                      langHasError(l) && 'text-red-700',
                    )}
                  >
                    {LANG_NAMES[l]}
                    {!form.text[l].title && l !== 'fr' && <span className="ms-1 text-xs text-amber-600">•</span>}
                  </button>
                ))}
              </div>
              <Button variant="ghost" size="sm" onClick={() => setPreview((p) => !p)} aria-pressed={preview}>
                {preview ? <Pencil className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                {preview ? t('content.edit') : t('content.preview')}
              </Button>
            </div>
            <div className="space-y-4 p-5" role="tabpanel" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
              {lang !== 'fr' && <p className="text-xs text-slate-500">{t('content.fallbackHint')}</p>}
              {preview ? (
                <div className="rounded-xl bg-slate-50 p-5">
                  <h2 className="text-2xl font-bold text-slate-900">{current.title || '—'}</h2>
                  {current.summary && <p className="mt-2 text-slate-600">{current.summary}</p>}
                  <RichText text={current.body} className="text-slate-700" />
                </div>
              ) : (
                <>
                  <TextField
                    label={t('content.pageTitle')}
                    value={current.title}
                    maxLength={150}
                    optional={lang !== 'fr'}
                    onChange={(e) => setText(lang, { title: e.target.value })}
                    error={fe(`text.${lang}.title`)}
                  />
                  <TextArea label={t('content.summary')} hint={t('content.summaryHint')} optional rows={2} maxLength={500} value={current.summary} onChange={(e) => setText(lang, { summary: e.target.value })} />
                  <TextArea
                    label={t('content.body')}
                    hint={t('content.bodyHint')}
                    optional
                    rows={16}
                    maxLength={20000}
                    className="font-mono text-[13px] leading-relaxed"
                    value={current.body}
                    onChange={(e) => setText(lang, { body: e.target.value })}
                  />
                </>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title={t('content.videos')}
              description={t('content.videosHelp')}
              actions={
                <Button variant="secondary" size="sm" onClick={() => setPicker('video')}>
                  <Video className="size-4" aria-hidden />
                  {t('content.addUploadedVideo')}
                </Button>
              }
            />
            <div className="space-y-4 p-5">
              <div className="flex flex-wrap items-end gap-2">
                <TextField
                  wrapperClassName="min-w-60 flex-1"
                  label={t('content.videoLink')}
                  placeholder="https://www.youtube.com/watch?v=…"
                  dir="ltr"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addVideoUrl();
                    }
                  }}
                  error={videoUrlError ?? undefined}
                />
                <Button variant="secondary" onClick={addVideoUrl} disabled={!videoUrl.trim()} className={videoUrlError ? 'mb-6' : ''}>
                  <Link2 className="size-4" aria-hidden />
                  {t('content.addLink')}
                </Button>
              </div>
              {form.videos.map((v, i) => (
                <div key={v.key} className="space-y-3 rounded-xl p-3 ring-1 ring-slate-200">
                  <div className="flex items-center gap-2">
                    <Video className="size-4 shrink-0 text-slate-500" aria-hidden />
                    <bdi dir="ltr" className="min-w-0 flex-1 truncate text-sm text-slate-700">{v.label || v.media?.filename}</bdi>
                    <ItemActions
                      first={i === 0}
                      last={i === form.videos.length - 1}
                      onMove={(d) => set('videos', move(form.videos, i, d))}
                      onRemove={() => set('videos', form.videos.filter((x) => x.key !== v.key))}
                    />
                  </div>
                  <LocalizedInputs label={t('content.videoTitle')} max={150} value={v.title} onChange={(title) => set('videos', form.videos.map((x) => (x.key === v.key ? { ...x, title } : x)))} />
                  {fe(`videos.${i}.url`) && <p className="text-xs font-medium text-red-600">{fe(`videos.${i}.url`)}</p>}
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader
              title={t('content.gallery')}
              description={t('content.galleryHelp')}
              actions={
                <Button variant="secondary" size="sm" onClick={() => setPicker('gallery')} disabled={form.gallery.length >= 30}>
                  <ImagePlus className="size-4" aria-hidden />
                  {t('content.addImage')}
                </Button>
              }
            />
            <div className="space-y-3 p-5">
              {form.gallery.length === 0 && <p className="text-sm text-slate-500">{t('content.noImages')}</p>}
              {form.gallery.map((g, i) => (
                <div key={g.key} className="flex gap-3 rounded-xl p-3 ring-1 ring-slate-200">
                  <MediaThumb media={g.media} className="size-20 shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex justify-end">
                      <ItemActions
                        first={i === 0}
                        last={i === form.gallery.length - 1}
                        onMove={(d) => set('gallery', move(form.gallery, i, d))}
                        onRemove={() => set('gallery', form.gallery.filter((x) => x.key !== g.key))}
                      />
                    </div>
                    <LocalizedInputs label={t('content.caption')} max={250} value={g.caption} onChange={(caption) => set('gallery', form.gallery.map((x) => (x.key === g.key ? { ...x, caption } : x)))} />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t('content.publishing')} />
            <div className="space-y-4 p-5">
              <Checkbox label={t('content.publishLabel')} description={t('content.publishHelp')} checked={form.published} onChange={(e) => set('published', e.target.checked)} />
              <TextField
                label={t('content.slug')}
                hint={t('content.slugHint')}
                dir="ltr"
                value={form.slug}
                maxLength={80}
                onChange={(e) => {
                  setSlugTouched(true);
                  set('slug', e.target.value.toLowerCase());
                }}
                error={fe('slug') ?? (save.error instanceof ApiError && save.error.code === 'SLUG_TAKEN' ? t('errors.SLUG_TAKEN') : undefined)}
              />
              <TextField label={t('content.order')} hint={t('content.orderHint')} type="number" inputMode="numeric" min={0} max={1000} value={form.order} onChange={(e) => set('order', e.target.value)} />
                <SelectField label={t('content.icon')} value={form.icon} onChange={(e) => set('icon', e.target.value)}>
                  <option value="">—</option>
                  {Object.keys(PAGE_ICONS).map((k) => (
                    <option key={k} value={k}>
                      {t(`content.icons.${k}`)}
                    </option>
                  ))}
                </SelectField>
            </div>
          </Card>

          <Card>
            <CardHeader title={t('content.cover')} description={t('content.coverHelp')} />
            <div className="space-y-3 p-5">
              {form.cover ? (
                <div className="relative">
                  <MediaThumb media={form.cover} className="aspect-[16/9] w-full rounded-xl" />
                  <button
                    type="button"
                    onClick={() => set('cover', null)}
                    className="absolute end-2 top-2 rounded-full bg-white/90 p-1.5 text-slate-700 shadow hover:bg-white"
                    aria-label={t('content.removeCover')}
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ) : (
                <p className="text-sm text-slate-500">{t('content.noCover')}</p>
              )}
              <Button variant="secondary" size="sm" onClick={() => setPicker('cover')}>
                <ImagePlus className="size-4" aria-hidden />
                {form.cover ? t('content.changeCover') : t('content.chooseImage')}
              </Button>
            </div>
          </Card>
        </div>
      </div>

      <MediaPicker
        open={picker !== null}
        onClose={() => setPicker(null)}
        kind={picker === 'video' ? 'video' : 'image'}
        onPick={(m) => {
          if (picker === 'cover') set('cover', m);
          if (picker === 'gallery') set('gallery', [...form.gallery, { key: key(), media: m, caption: {} }]);
          if (picker === 'video') set('videos', [...form.videos, { key: key(), media: m, title: {}, label: m.filename ?? '' }]);
        }}
      />

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        size="sm"
        title={t('common.delete')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={async () => {
                await remove.mutateAsync(page!.id);
                navigate('/app/content', { replace: true });
              }}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">{t('content.deleteConfirm', { title: form.text.fr.title })}</p>
      </Modal>
    </form>
  );
}

function ItemActions({ first, last, onMove, onRemove }: { first: boolean; last: boolean; onMove: (delta: number) => void; onRemove: () => void }) {
  const { t } = useTranslation();
  const btn = 'rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30';
  return (
    <div className="flex shrink-0 gap-1">
      <button type="button" className={btn} disabled={first} onClick={() => onMove(-1)} aria-label={t('treatment.moveUp')}>
        <ArrowUp className="size-4" />
      </button>
      <button type="button" className={btn} disabled={last} onClick={() => onMove(1)} aria-label={t('treatment.moveDown')}>
        <ArrowDown className="size-4" />
      </button>
      <button type="button" className={cn(btn, 'hover:bg-red-50 hover:text-red-700')} onClick={onRemove} aria-label={t('content.remove')}>
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}
