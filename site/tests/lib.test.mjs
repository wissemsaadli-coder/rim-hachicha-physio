import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkConfig, esc, fill, frenchSpaces, savings } from '../src/lib.mjs';

const read = (f) => JSON.parse(readFileSync(new URL(`../content/${f}.json`, import.meta.url)));
const config = () => read('config');

test('text is escaped before it becomes HTML', () => {
  assert.equal(esc(`<img src=x onerror="a('b')">&`), '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;');
});
test('sentences are filled, and an unknown value stops the build', () => {
  assert.equal(fill('{n} DT', { n: 5 }), '5 DT');
  assert.throws(() => fill('{typo}', { n: 5 }));
});
test('yearly saving', () => assert.equal(savings({ monthly: 89, yearly: 890 }), 178));
test('French punctuation does not wrap', () => assert.equal(frenchSpaces(['« Oui ? »'])[0], '«\u00a0Oui\u00a0?\u00a0»'));
test('the settings are valid, and mistakes are refused', () => {
  checkConfig(config());
  for (const bad of [{ phone: '21 409 809' }, { whatsapp: '+216' }, { email: 'a@b.tn?bcc=x@y.tn' }, { demoUrl: 'javascript:alert(1)' }, { demoUrl: 'http://demo.test' }, { pricing: { ...config().pricing, monthly: '89' } }])
    assert.throws(() => checkConfig({ ...config(), ...bad }), undefined, JSON.stringify(bad));
});
test('the three languages have the same texts', () => {
  const shape = (v) => (typeof v === 'string' ? 'text' : Array.isArray(v) ? v.map(shape) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])));
  const fr = shape(read('fr'));
  for (const l of ['ar', 'en']) assert.deepEqual(shape(read(l)), fr, l);
});
