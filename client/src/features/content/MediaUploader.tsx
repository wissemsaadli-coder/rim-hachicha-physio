import { Upload } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { errorMessage } from '../../lib/errors';
import type { MediaItem } from '../../lib/types';
import { useUploadMedia } from './api';

const ACCEPT = { image: 'image/jpeg,image/png,image/webp,image/avif', video: 'video/mp4,video/webm,video/quicktime' };
export const MAX_MB = { image: 8, video: 80 };

/** Upload button with progress; checks type and size before sending. */
export function MediaUploader({ kind, onUploaded, multiple = false }: { kind?: 'image' | 'video'; onUploaded?: (m: MediaItem) => void; multiple?: boolean }) {
  const { t } = useTranslation();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadMedia();
  const [progress, setProgress] = useState<{ name: string; ratio: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handle = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    for (const file of Array.from(files)) {
      const fileKind = file.type.startsWith('video/') ? 'video' : file.type.startsWith('image/') ? 'image' : null;
      if (!fileKind || (kind && fileKind !== kind)) {
        setError(t('errors.UNSUPPORTED_FILE_TYPE'));
        continue;
      }
      if (file.size > MAX_MB[fileKind] * 1024 * 1024) {
        setError(t('content.tooLarge', { name: file.name, max: MAX_MB[fileKind] }));
        continue;
      }
      setProgress({ name: file.name, ratio: 0 });
      try {
        const media = await upload.mutateAsync({ file, onProgress: (ratio) => setProgress({ name: file.name, ratio }) });
        onUploaded?.(media);
      } catch (err) {
        setError(errorMessage(t, err));
      }
    }
    setProgress(null);
    if (input.current) input.current.value = '';
  };

  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-white px-4 text-sm font-medium text-slate-700 ring-1 ring-slate-300 ring-inset focus-within:ring-2 focus-within:ring-brand-600 hover:bg-slate-50"
      >
        <Upload className="size-4" aria-hidden />
        {kind === 'video' ? t('content.uploadVideo') : kind === 'image' ? t('content.uploadImage') : t('content.uploadFiles')}
        <input
          ref={input}
          id={id}
          type="file"
          className="sr-only"
          accept={kind ? ACCEPT[kind] : `${ACCEPT.image},${ACCEPT.video}`}
          multiple={multiple}
          disabled={Boolean(progress)}
          onChange={(e) => void handle(e.target.files)}
        />
      </label>
      <p className="text-xs text-slate-500">{t('content.uploadHint', { image: MAX_MB.image, video: MAX_MB.video })}</p>
      {progress && (
        <div aria-live="polite">
          <p className="mb-1 truncate text-xs text-slate-600">{t('content.uploading', { name: progress.name })}</p>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.ratio * 100)}>
            <div className="h-full bg-brand-600 transition-[width]" style={{ width: `${Math.round(progress.ratio * 100)}%` }} />
          </div>
        </div>
      )}
      {error && <Alert variant="error">{error}</Alert>}
    </div>
  );
}
