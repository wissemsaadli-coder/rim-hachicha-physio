import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import arSite from '@locales/ar.json';
import enSite from '@locales/en.json';
import frSite from '@locales/fr.json';
import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';

const PLURAL = /_(zero|one|two|few|many|other)$/;
type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    if (typeof value === 'string') out.set(prefix + key, value);
    else for (const [k, v] of flatten(value, `${prefix}${key}.`)) out.set(k, v);
  }
  return out;
}
const keys = (tree: Tree) => [...new Set([...flatten(tree).keys()].map((k) => k.replace(PLURAL, '')))].sort();
const variables = (text = '') => (text.match(/{{\w+}}/g) ?? []).sort();

const all = { fr: { ...frSite, app: fr }, ar: { ...arSite, app: ar }, en: { ...enSite, app: en } } as unknown as Record<string, Tree>;

describe('texts of the app', () => {
  it.each(['ar', 'en'])('%s has the same texts and variables as fr', (lang) => {
    expect(keys({ app: all[lang]!.app! })).toEqual(keys({ app: all.fr!.app! }));
    const french = flatten(fr as Tree);
    for (const [key, text] of flatten(all[lang]!.app as Tree)) if (french.has(key) && !PLURAL.test(key)) expect(variables(text), key).toEqual(variables(french.get(key)));
  });

  it('has every text the screens ask for, in every language', () => {
    const src = join(import.meta.dirname, '../src');
    const used = new Set<string>();
    for (const file of readdirSync(src, { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(file)) continue;
      for (const m of readFileSync(join(src, file), 'utf8').matchAll(/\bt\(\s*'([\w.]+)'/g)) used.add(m[1]!);
    }
    expect(used.size).toBeGreaterThan(100);
    for (const lang of ['fr', 'ar', 'en']) {
      const known = new Set(keys(all[lang]!));
      expect([...used].filter((k) => !known.has(k)), lang).toEqual([]);
    }
  });
});
