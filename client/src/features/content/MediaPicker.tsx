import { Check, Film } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Spinner';
import { mediaUrl } from '../../lib/api';
import { cn } from '../../lib/cn';
import type { MediaItem } from '../../lib/types';
import { useMediaLibrary } from './api';
import { localized } from './localize';
import { MediaUploader } from './MediaUploader';

export function MediaThumb({ media, className }: { media: MediaItem; className?: string }) {
  const { i18n } = useTranslation();
  return media.kind === 'image' ? (
    <img src={mediaUrl(media.url)} alt={localized(media.alt, i18n.language)} loading="lazy" className={cn('object-cover', className)} />
  ) : (
    <div className={cn('flex flex-col items-center justify-center gap-1 bg-slate-800 p-2 text-white', className)}>
      <Film className="size-6" aria-hidden />
      <span className="line-clamp-2 text-center text-xs break-all">{media.filename}</span>
    </div>
  );
}

/** Choose an image or video from the library, or upload a new one. */
export function MediaPicker({ open, onClose, kind, onPick }: { open: boolean; onClose: () => void; kind: 'image' | 'video'; onPick: (m: MediaItem) => void }) {
  const { t } = useTranslation();
  const { data, isLoading } = useMediaLibrary(kind, open);
  const pick = (m: MediaItem) => {
    onPick(m);
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} size="lg" title={kind === 'image' ? t('content.chooseImage') : t('content.chooseVideo')}>
      <div className="space-y-4">
        <MediaUploader kind={kind} onUploaded={pick} />
        {isLoading ? (
          <div className="flex justify-center p-6 text-brand-700">
            <Spinner className="size-6" />
          </div>
        ) : !data?.length ? (
          <p className="text-sm text-slate-500">{t('content.libraryEmpty')}</p>
        ) : (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {data.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => pick(m)}
                  className="group relative block w-full overflow-hidden rounded-lg ring-1 ring-slate-200 hover:ring-2 hover:ring-brand-600"
                  aria-label={t('content.pick', { name: m.filename ?? '' })}
                >
                  <MediaThumb media={m} className="aspect-square w-full" />
                  <span className="absolute end-1 top-1 hidden rounded-full bg-brand-700 p-1 text-white group-hover:block" aria-hidden>
                    <Check className="size-3" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
