export const isRTL = () => document.documentElement.dir === 'rtl';

/** A browser changes direction on the spot. */
export async function applyDirection(rtl: boolean): Promise<boolean> {
  document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  return false;
}
