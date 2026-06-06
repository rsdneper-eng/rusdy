import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sibeta.app',
  appName: 'Si-BETA',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
