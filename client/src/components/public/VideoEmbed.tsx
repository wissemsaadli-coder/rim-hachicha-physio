import { Play } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { localized } from '../../features/content/localize';
import { mediaUrl } from '../../lib/api';
import type { PageVideo } from '../../lib/types';

/**
 * Uploaded videos play directly. YouTube and Vimeo load only after a click, so
 * visitors are not tracked by those sites until they choose to watch.
 */
export function VideoEmbed({ video }: { video: PageVideo }) {
  const { t, i18n } = useTranslation();
  const [playing, setPlaying] = useState(false);
  const title = localized(video.title, i18n.language) || t('site.video');

  if (video.provider === 'upload' && video.media) {
    return (
      <figure>
        <video controls preload="metadata" className="aspect-video w-full rounded-2xl bg-black" aria-label={title}>
          <source src={mediaUrl(video.media.url)} type={video.media.mimeType} />
        </video>
        {localized(video.title, i18n.language) && <figcaption className="mt-2 text-sm text-slate-600">{title}</figcaption>}
      </figure>
    );
  }
  if (!video.externalId) return null;
  const src =
    video.provider === 'youtube'
      ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.externalId)}?autoplay=1&rel=0`
      : `https://player.vimeo.com/video/${encodeURIComponent(video.externalId)}?autoplay=1&dnt=1`;
  return (
    <figure>
      <div className="relative aspect-video overflow-hidden rounded-2xl bg-slate-900">
        {playing ? (
          <iframe
            src={src}
            title={title}
            className="absolute inset-0 size-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            loading="lazy"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            className="group absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-brand-900 to-slate-900 p-6 text-center text-white"
          >
            <span className="flex size-16 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/30 transition group-hover:scale-105 group-hover:bg-white/25">
              <Play className="size-7 translate-x-0.5 fill-white" aria-hidden />
            </span>
            <span className="font-medium">{title}</span>
            <span className="text-xs text-white/70">{t('site.videoConsent', { provider: video.provider === 'youtube' ? 'YouTube' : 'Vimeo' })}</span>
          </button>
        )}
      </div>
      {playing && localized(video.title, i18n.language) && <figcaption className="mt-2 text-sm text-slate-600">{title}</figcaption>}
    </figure>
  );
}
