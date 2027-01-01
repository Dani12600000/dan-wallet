import type { ExpoConfig } from 'expo/config';
import { nome, versao } from './nome.json';

/**
 * Há duas apps, que podem estar instaladas ao mesmo tempo: a de uso real e a
 * de testes. O identificador da real nunca pode mudar: o Android passaria a
 * tratá-la como outra app, sem os dados.
 */
const usoReal = process.env.VARIANTE === 'real';
/** Sobe sempre com a versão: o Android não instala nem repõe cópias de uma mais recente. */
const [maior = 0, menor = 0, acerto = 0] = versao.split('.').map(Number);

const config: ExpoConfig = {
  // O nome visível e a versão mudam-se só em nome.json. O nome não afeta os dados.
  name: usoReal ? nome : `${nome} (testes)`,
  slug: 'dan-wallet',
  scheme: usoReal ? 'danwallet' : 'danwallet-dev',
  version: versao,
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  platforms: ['android'],
  icon: './assets/icone.png',
  // Enquanto a app abre, a mesma cor do topo (src/tema.ts).
  backgroundColor: '#F7C873',
  android: {
    package: usoReal ? 'pt.dan.wallet' : 'pt.dan.wallet.dev',
    versionCode: maior * 10_000 + menor * 100 + acerto,
    // As regras estão em plugins/copia-automatica.js.
    allowBackup: true,
    predictiveBackGestureEnabled: false,
    // Para abrir a instalação de uma versão nova. Quem decide é sempre a pessoa.
    permissions: ['android.permission.REQUEST_INSTALL_PACKAGES'],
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
      backgroundColor: '#F7C873',
    },
  },
  extra: {
    // A de testes não se atualiza pelo GitHub, que só tem a real. A variável serve para simular.
    usoReal,
    simularAtualizacoes: process.env.DAN_WALLET_ATUALIZACOES ?? '',
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-system-ui',
    'expo-sharing',
    [
      'expo-font',
      {
        android: {
          fonts: [
            {
              fontFamily: 'Gabarito',
              fontDefinitions: [
                [400, 'Regular'],
                [600, 'SemiBold'],
                [700, 'Bold'],
                [800, 'ExtraBold'],
              ].map(([weight, nome]) => ({
                weight,
                path: `../node_modules/@expo-google-fonts/gabarito/${weight}${nome}/Gabarito_${weight}${nome}.ttf`,
              })),
            },
          ],
        },
      },
    ],
    ['expo-camera', { recordAudioAndroid: false }],
    // A cópia automática já deixa de fora o que ela guarda.
    ['expo-secure-store', { configureAndroidBackup: false, faceIDPermission: false }],
    './plugins/copia-automatica',
    './plugins/rede-local',
    './plugins/privacidade',
    ...(usoReal ? ['./plugins/assinatura'] : []),
  ],
};

export default config;
