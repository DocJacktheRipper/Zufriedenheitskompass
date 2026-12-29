import type { CapacitorConfig } from '@capacitor/cli';

/** Android-App: verpackt den fertigen Build (dist) in eine App-Hülle. */
const config: CapacitorConfig = {
  appId: 'app.zufriedenheitskompass',
  appName: 'Kompass',
  webDir: 'dist',
  android: { allowMixedContent: false },
};

export default config;
