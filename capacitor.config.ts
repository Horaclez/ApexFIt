import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'cl.apexfit.app',
  appName: 'ApexFit',
  webDir: 'dist',
  server: { androidScheme: 'https' },
  backgroundColor: '#000000',
};

export default config;
