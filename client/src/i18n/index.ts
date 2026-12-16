import i18n, { type BackendModule, type ResourceKey } from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';

export const LANGUAGES = [
  { code: 'fr', label: 'Français', dir: 'ltr' },
  { code: 'ar', label: 'العربية', dir: 'rtl' },
  { code: 'en', label: 'English', dir: 'ltr' },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

export function directionOf(lang: string): 'ltr' | 'rtl' {
  return lang.startsWith('ar') ? 'rtl' : 'ltr';
}

function applyDocumentLanguage(lang: string) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.documentElement.dir = directionOf(lang);
}

/**
 * Each language is its own file, downloaded only when it is used: a visitor
 * reading French does not pay for the Arabic and English texts.
 */
const loaders: Record<string, () => Promise<{ default: ResourceKey }>> = {
  fr: () => import('./locales/fr.json'),
  ar: () => import('./locales/ar.json'),
  en: () => import('./locales/en.json'),
};

const lazyBackend: BackendModule = {
  type: 'backend',
  init: () => undefined,
  read(language, _namespace, callback) {
    const load = loaders[language];
    if (!load) return callback(null, {});
    load().then(
      (m) => callback(null, m.default),
      (err: Error) => callback(err, null),
    );
  },
};

/** Resolves once the first language is loaded; the app renders after it. */
export const i18nReady = i18n
  .use(lazyBackend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    ns: ['translation'],
    defaultNS: 'translation',
    load: 'languageOnly',
    fallbackLng: 'fr',
    supportedLngs: ['fr', 'ar', 'en'],
    nonExplicitSupportedLngs: true,
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator', 'htmlTag'],
      lookupLocalStorage: 'lang',
      caches: ['localStorage'],
    },
    returnNull: false,
  });

void i18nReady.then(() => applyDocumentLanguage(i18n.resolvedLanguage ?? 'fr'));
i18n.on('languageChanged', applyDocumentLanguage);

export default i18n;
