import type { ExpoConfig } from 'expo/config';

/**
 * APP_VARIANT=preview makes a test build that installs next to the real app and
 * may talk to a server on the local network over plain http. Store builds only use https.
 */
const preview = process.env.APP_VARIANT === 'preview';

const config: ExpoConfig = {
  name: preview ? 'Physiotherapy (test)' : 'Physiotherapy',
  slug: 'physiotherapy',
  version: '1.0.0',
  scheme: 'physiotherapy',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: preview ? 'tn.physiotherapy.app.preview' : 'tn.physiotherapy.app',
    supportsTablet: true,
    config: { usesNonExemptEncryption: false },
  },
  android: {
    package: preview ? 'tn.physiotherapy.app.preview' : 'tn.physiotherapy.app',
    // Nothing of a patient's file may leave the phone in a cloud backup.
    allowBackup: false,
    // Asked for by the templates, never used here.
    blockedPermissions: ['READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', 'SYSTEM_ALERT_WINDOW'].map((p) => `android.permission.${p}`),
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', monochromeImage: './assets/adaptive-icon-mono.png', backgroundColor: '#0f766e' },
  },
  web: { output: 'single', bundler: 'metro', favicon: './assets/favicon.png' },
  plugins: [
    'expo-router',
    ['expo-splash-screen', { image: './assets/splash.png', imageWidth: 140, backgroundColor: '#0f766e' }],
    ['expo-localization', { supportsRTL: true }],
    'expo-secure-store',
    'expo-status-bar',
    'expo-system-ui',
    ['expo-build-properties', { android: { usesCleartextTraffic: preview } }],
  ],
  experiments: { typedRoutes: true },
};

export default config;
