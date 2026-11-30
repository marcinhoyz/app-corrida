import type { ConfigContext, ExpoConfig } from 'expo/config';

// Estende o app.json com valores que vêm do ambiente (não versionados).
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    config: {
      ...config.android?.config,
      // Necessário para o react-native-maps no Android (Google Maps SDK).
      googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY },
    },
  },
});
