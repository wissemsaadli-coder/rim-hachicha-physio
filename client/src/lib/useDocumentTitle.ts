import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/** Sets the browser tab title and the meta description for search engines and link previews. */
export function useDocumentTitle(title?: string, description?: string) {
  const { t } = useTranslation();
  const app = t('common.appName');
  useEffect(() => {
    document.title = title ? `${title} · ${app}` : `${app} · ${t('common.appTagline')}`;
    if (description !== undefined) {
      let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'description';
        document.head.appendChild(meta);
      }
      meta.content = description;
    }
  }, [title, description, app, t]);
}
