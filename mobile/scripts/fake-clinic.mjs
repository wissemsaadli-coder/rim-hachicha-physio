/**
 * A stand-in clinic for the emulator check: just enough of the API to connect,
 * sign in and see the patient's home screen. Used by android-smoke.sh.
 */
import { createServer } from 'node:http';

const user = {
  id: '64b000000000000000000001',
  firstName: 'Amine',
  lastName: 'Ben Salah',
  phone: '+21698765432',
  role: 'client',
  permissions: [],
  preferredLanguage: 'fr',
  isActive: true,
  mustChangePassword: false,
  notificationSettings: { sound: true, desktop: false, mutedTypes: [] },
};
const answers = {
  '/api/content/clinic': { clinic: { name: 'Cabinet Test', nameAr: 'عيادة تجريبية', phone: '+21671000000', address: 'La Marsa', brandColor: 'teal', allowSignup: true, demo: false } },
  '/api/auth/login': { user, tokens: { accessToken: 'access', refreshToken: 'refresh' } },
  '/api/auth/me': { user },
};

createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  const signedIn = req.headers.authorization === 'Bearer access';
  const found = path === '/api/auth/me' && !signedIn ? undefined : answers[path];
  console.log(req.method, path, found ? 200 : 404);
  res.writeHead(found ? 200 : 404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(found ?? { error: { code: 'NOT_FOUND' } }));
}).listen(4000, () => console.log('ready'));
