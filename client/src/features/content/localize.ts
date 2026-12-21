import type { ContentPage, LocalizedText, PageText } from '../../lib/types';

type Lang = 'fr' | 'ar' | 'en';
/** Browsers often add a region ("ar-TN"). */
const asLang = (lang: string): Lang => (lang.startsWith('ar') ? 'ar' : lang.startsWith('en') ? 'en' : 'fr');

/** The page in the visitor's language, falling back to French (always filled in). */
export function pageText(page: Pick<ContentPage, 'text'>, lang: string): PageText & { lang: Lang } {
  const l = asLang(lang);
  const t = page.text[l];
  return t?.title ? { ...t, lang: l } : { ...page.text.fr, lang: 'fr' };
}

export function localized(text: LocalizedText | undefined, lang: string): string {
  if (!text) return '';
  return text[asLang(lang)] || text.fr || text.en || text.ar || '';
}

/** "Entorse de la cheville" → "entorse-de-la-cheville" */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

