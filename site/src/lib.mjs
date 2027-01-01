const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Text to HTML: everything from content/ goes through here. */
export const esc = (value) => String(value).replace(/[&<>"']/g, (c) => entities[c]);

/** Replaces {name} in a sentence. */
export const fill = (sentence, values) => sentence.replace(/\{(\w+)\}/g, (_, k) => {
  if (!(k in values)) throw new Error(`Unknown value {${k}}`);
  return String(values[k]);
});

/** What a year's subscription saves over twelve months. */
export const savings = ({ monthly, yearly }) => monthly * 12 - yearly;

/** Stops the build on a typo in config.json instead of publishing a wrong price or a dead link. */
export function checkConfig(c) {
  const fail = (m) => { throw new Error(`content/config.json: ${m}`); };
  if (!/^\+\d{8,15}$/.test(c.phone)) fail('phone must look like +21621409809');
  if (c.whatsapp && !/^\d{8,15}$/.test(c.whatsapp)) fail('whatsapp must hold digits only, country code first (or "" to hide it)');
  if (!/^[^\s@<>"?&]+@[^\s@<>"?&]+\.[a-z]{2,}$/i.test(c.email)) fail('email is not valid');
  if (new URL(c.demoUrl).protocol !== 'https:') fail('demoUrl must start with https://');
  for (const k of ['monthly', 'yearly', 'setup', 'launchClinics'])
    if (!Number.isInteger(c.pricing[k]) || c.pricing[k] < 0) fail(`pricing.${k} must be a whole number`);
  return c;
}

/** French puts a space before ? ! : ; and inside « »: keep it from breaking the line there. */
export const frenchSpaces = (v) => {
  if (typeof v === 'string') return v.replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
  if (Array.isArray(v)) return v.map(frenchSpaces);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, frenchSpaces(x)]));
};
