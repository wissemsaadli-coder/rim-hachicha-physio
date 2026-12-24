import { reloadAppAsync } from 'expo';
import { I18nManager } from 'react-native';

export const isRTL = () => I18nManager.isRTL;

/**
 * Phones fix the reading direction when the app starts, so moving between
 * Arabic and the other languages restarts it. Returns true when it will.
 */
export async function applyDirection(rtl: boolean): Promise<boolean> {
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  if (I18nManager.isRTL === rtl) return false;
  await reloadAppAsync('Reading direction changed');
  return true;
}
