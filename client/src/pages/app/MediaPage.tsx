import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, PageHeader } from '../../components/ui/Card';
import { TextField } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { PageLoader } from '../../components/ui/Spinner';
import { useDeleteMedia, useMediaLibrary, useUpdateMediaAlt } from '../../features/content/api';
import { MediaThumb } from '../../features/content/MediaPicker';
import { MediaUploader } from '../../features/content/MediaUploader';
import { errorMessage } from '../../lib/errors';
import { formatDate, localeFor } from '../../lib/format';
import type { LocalizedText, MediaItem } from '../../lib/types';

function size(bytes: number | undefined, lang: string) {
  const mb = (bytes ?? 0) >= 1024 * 1024;
  return new Intl.NumberFormat(localeFor(lang), {
    style: 'unit',
    unit: mb ? 'megabyte' : 'kilobyte',
    unitDisplay: 'short',
    maximumFractionDigits: mb ? 1 : 0,
  }).format(mb ? (bytes ?? 0) / 1024 / 1024 : Math.max(1, (bytes ?? 0) / 1024));
}

export function MediaPage() {
  const { t, i18n } = useTranslation();
  const { data, isLoading, isError, error } = useMediaLibrary();
  const updateAlt = useUpdateMediaAlt();
  const remove = useDeleteMedia();
  const [editing, setEditing] = useState<MediaItem | null>(null);
  const [alt, setAlt] = useState<LocalizedText>({});
  const [deleting, setDeleting] = useState<MediaItem | null>(null);

  return (
    <>
      <Link to="/app/content" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-700">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />
        {t('content.title')}
      </Link>
      <PageHeader title={t('content.mediaLibrary')} description={t('content.mediaIntro')} />
      <Card className="mb-6 p-5">
        <MediaUploader multiple />
      </Card>

      {isLoading ? (
        <PageLoader />
      ) : isError ? (
        <Alert variant="error">{errorMessage(t, error)}</Alert>
      ) : !data?.length ? (
        <Card className="p-10 text-center text-sm text-slate-500">{t('content.libraryEmpty')}</Card>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {data.map((m) => (
            <li key={m.id}>
              <Card className="overflow-hidden">
                <MediaThumb media={m} className="aspect-[4/3] w-full" />
                <div className="space-y-1 p-3">
                  <p className="truncate text-sm font-medium text-slate-900" title={m.filename}>
                    <bdi>{m.filename}</bdi>
                  </p>
                  <p className="text-xs text-slate-500">
                    {size(m.size, i18n.language)} · {formatDate(m.createdAt, i18n.language)}
                  </p>
                  {m.kind === 'image' && !m.alt?.fr && <p className="text-xs text-amber-700">{t('content.altMissing')}</p>}
                  <div className="flex justify-end gap-1 pt-1">
                    {m.kind === 'image' && (
                      <button
                        type="button"
                        onClick={() => {
                          updateAlt.reset();
                          setAlt(m.alt ?? {});
                          setEditing(m);
                        }}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        aria-label={t('content.editAlt', { name: m.filename })}
                      >
                        <Pencil className="size-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        remove.reset();
                        setDeleting(m);
                      }}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                      aria-label={t('content.deleteFile', { name: m.filename })}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={t('content.altTitle')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              loading={updateAlt.isPending}
              onClick={async () => {
                try {
                  await updateAlt.mutateAsync({ id: editing!.id, alt });
                  setEditing(null);
                } catch {
                  /* shown */
                }
              }}
            >
              {t('common.save')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {updateAlt.isError && <Alert variant="error">{errorMessage(t, updateAlt.error)}</Alert>}
          {editing && <MediaThumb media={editing} className="max-h-48 w-full rounded-lg" />}
          <p className="text-sm text-slate-600">{t('content.altHelp')}</p>
          {(['fr', 'ar', 'en'] as const).map((l) => (
            <TextField
              key={l}
              label={`${t('content.altLabel')} (${l.toUpperCase()})`}
              dir={l === 'ar' ? 'rtl' : 'ltr'}
              optional={l !== 'fr'}
              maxLength={250}
              value={alt[l] ?? ''}
              onChange={(e) => setAlt((a) => ({ ...a, [l]: e.target.value }))}
            />
          ))}
        </div>
      </Modal>

      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        size="sm"
        title={t('common.delete')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={async () => {
                try {
                  await remove.mutateAsync(deleting!.id);
                  setDeleting(null);
                } catch {
                  /* shown */
                }
              }}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      >
        {remove.isError && (
          <Alert variant="error" className="mb-3">
            {errorMessage(t, remove.error)}
          </Alert>
        )}
        <p className="text-sm text-slate-600">{t('content.deleteFileConfirm', { name: deleting?.filename })}</p>
      </Modal>
    </>
  );
}
