import './polyfills';
import arSite from '@locales/ar.json';
import enSite from '@locales/en.json';
import frSite from '@locales/fr.json';
import type { Language } from '@shared/types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from './ar.json';
import { applyDirection } from './direction';
import en from './en.json';
import fr from './fr.json';

const LANG_KEY = 'lang';
export const LANGUAGES: Language[] = ['fr', 'ar', 'en'];
const isLanguage = (v: unknown): v is Language => LANGUAGES.includes(v as Language);

/** The website's texts, plus the app's own under "app". */
const resources = {
  fr: { translation: { ...frSite, app: fr } },
  ar: { translation: { ...arSite, app: ar } },
  en: { translation: { ...enSite, app: en } },
};

/** The language chosen in the app, else the phone's, else French. */
export async function startI18n(): Promise<void> {
  const saved = await AsyncStorage.getItem(LANG_KEY).catch(() => null);
  const phone = getLocales()
    .map((l) => l.languageCode)
    .find(isLanguage);
  const lng = isLanguage(saved) ? saved : (phone ?? 'fr');
  await i18n.use(initReactI18next).init({ resources, lng, fallbackLng: 'fr', interpolation: { escapeValue: false }, returnNull: false });
  await applyDirection(lng === 'ar');
}

export const currentLanguage = () => (i18n.resolvedLanguage ?? 'fr') as Language;

export async function hasChosenLanguage(): Promise<boolean> {
  return isLanguage(await AsyncStorage.getItem(LANG_KEY).catch(() => null));
}

export async function changeLanguage(lang: Language): Promise<void> {
  await AsyncStorage.setItem(LANG_KEY, lang);
  await i18n.changeLanguage(lang);
  await applyDirection(lang === 'ar');
}
