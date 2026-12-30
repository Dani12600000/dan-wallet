const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/**
 * O Android só deixa usar HTTP se a app o pedir. Serve para falar com o
 * computador na rede de casa; o conteúdo já vai cifrado (nucleo/src/ligacao.ts).
 *
 * O leitor de QR da Google traz um serviço que envia estatísticas de uso. Sem
 * ele, o QR lê-se na mesma e não sai nada do telemóvel.
 */
const ESTATISTICAS = [
  'com.google.android.datatransport.runtime.backends.TransportBackendDiscovery',
  'com.google.android.datatransport.runtime.scheduling.jobscheduling.JobInfoSchedulerService',
];

module.exports = function comRedeLocal(config) {
  return withAndroidManifest(config, (c) => {
    c.modResults = AndroidConfig.Manifest.ensureToolsAvailable(c.modResults);
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    app.$['android:usesCleartextTraffic'] = 'true';
    const outros = (app.service ?? []).filter((s) => !ESTATISTICAS.includes(s.$['android:name']));
    app.service = [...outros, ...ESTATISTICAS.map((nome) => ({ $: { 'android:name': nome, 'tools:node': 'remove' } }))];
    return c;
  });
};
