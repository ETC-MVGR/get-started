import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.etc.mvgr',
  appName: 'ETC Club',
  webDir: 'dist-apk',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#f5f4f0',
  },
};

export default config;
