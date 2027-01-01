import type { ExpoConfig } from 'expo/config';
import { nome } from './nome.json';

/**
 * Há duas apps, que podem estar instaladas ao mesmo tempo: a de uso real e a
 * de testes. O identificador da real nunca pode mudar: o Android passaria a
 * tratá-la como outra app, sem os dados.
 */
const usoReal = process.env.VARIANTE === 'real';

const config: ExpoConfig = {
  // O nome visível muda-se só em nome.json. Não afeta os dados.
  name: usoReal ? nome : `${nome} (testes)`,
  slug: 'dan-wallet',
  scheme: usoReal ? 'danwallet' : 'danwallet-dev',
  version: '0.11.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  platforms: ['android'],
  icon: './assets/icone.png',
  android: {
    package: usoReal ? 'pt.dan.wallet' : 'pt.dan.wallet.dev',
    // Sobe a cada versão instalada: o Android não repõe cópias de uma versão mais recente.
    versionCode: 12,
    // As regras estão em plugins/copia-automatica.js.
    allowBackup: true,
    predictiveBackGestureEnabled: false,
    // O modelo do Expo pede-as, mas a app não precisa de nenhuma.
    blockedPermissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.RECORD_AUDIO',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.VIBRATE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
    adaptiveIcon: {
      foregroundImage: './assets/icone-frente.png',
      backgroundColor: '#1F5E4B',
    },
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-system-ui',
    'expo-sharing',
    ['expo-camera', { recordAudioAndroid: false }],
    // A cópia automática já deixa de fora o que ela guarda.
    ['expo-secure-store', { configureAndroidBackup: false, faceIDPermission: false }],
    './plugins/copia-automatica',
    './plugins/rede-local',
    ...(usoReal ? ['./plugins/assinatura'] : []),
  ],
};

export default config;
