// Writes dist/_redirects for Netlify, after the build. The site forwards /api to the
// API server, so browsers see one single address: the sign-in cookies stay first-party
// (Safari and others block cookies of another site). netlify.toml cannot read
// environment variables in its own redirects, hence this script.
import { writeFileSync } from 'node:fs';

const value = process.env.API_ORIGIN?.trim();
let api;
try {
  api = new URL(value);
} catch {
  /* reported below */
}
if (!api || !['https:', 'http:'].includes(api.protocol)) {
  console.error('Set API_ORIGIN to the address of the API server, e.g. https://my-demo-api.onrender.com');
  process.exit(1);
}

const file = new URL('../dist/_redirects', import.meta.url);
writeFileSync(file, `/api/*  ${api.origin}/api/:splat  200\n/*  /index.html  200\n`);
console.log(`/api is forwarded to ${api.origin}`);
