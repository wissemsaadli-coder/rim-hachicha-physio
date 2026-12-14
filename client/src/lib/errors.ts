import type { TFunction } from 'i18next';
import { ApiError } from './api';

/** Translates any thrown error into a user-facing message in the current language. */
export function errorMessage(t: TFunction, err: unknown): string {
  if (err instanceof ApiError) {
    return t(`errors.${err.code}`, { defaultValue: t('errors.GENERIC') });
  }
  return t('errors.GENERIC');
}

/** Translates a validation code (from zod on the client or the API) into a field message. */
export function fieldMessage(t: TFunction, code: string | undefined): string | undefined {
  if (!code) return undefined;
  return t(`validation.${code}`, { defaultValue: t('validation.INVALID') });
}
