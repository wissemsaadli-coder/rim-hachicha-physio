import { useEffect } from 'react';
import { useClinicBrand } from '../features/clinic/brand';

/** Sets the browser tab title and the meta description for search engines and link previews. */
export function useDocumentTitle(title?: string, description?: string) {
  const { name, tagline } = useClinicBrand();
  useEffect(() => {
    document.title = title ? `${title} · ${name}` : [name, tagline].filter(Boolean).join(' · ');
    if (description !== undefined) {
      let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'description';
        document.head.appendChild(meta);
      }
      meta.content = description;
    }
  }, [title, description, name, tagline]);
}
