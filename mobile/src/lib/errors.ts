import type { TFunction } from 'i18next';
import { ApiError } from './api';

/** Translates any thrown error into a message in the current language. */
export function errorMessage(t: TFunction, err: unknown): string {
  if (!(err instanceof ApiError)) return t('errors.GENERIC');
  if (err.code === 'TOO_LATE_TO_CANCEL') return t('errors.TOO_LATE_TO_CANCEL', { hours: (err.details as { hours?: number } | undefined)?.hours ?? '' });
  return t(`errors.${err.code}`, { defaultValue: t('errors.GENERIC') });
}

/** Translates a validation code, from the app or the API, into a field message. */
export function fieldMessage(t: TFunction, code: string | undefined): string | undefined {
  return code ? t(`validation.${code}`, { defaultValue: t('validation.INVALID') }) : undefined;
}
