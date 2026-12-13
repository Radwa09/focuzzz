import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.focuzzz.mobile',
  appName: 'Focuzzz',
  webDir: 'public',
  server: {
    url: 'https://focuzzz-web.vercel.app',
    cleartext: false,
  },
  android: {
    backgroundColor: '#09090B',
    allowMixedContent: false,
  },
};

export default config;
