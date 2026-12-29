const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Assina a app de uso real com a chave definitiva, que está fora do projeto. O
 * script apk.ps1 diz onde, em DAN_WALLET_CHAVE. Sem a chave, a compilação falha:
 * nunca usa a de testes em seu lugar.
 */
const CONFIGURACAO = `
        real {
            def dados = new Properties()
            def ficheiroDados = new File(System.getenv('DAN_WALLET_CHAVE') ?: { throw new GradleException('Falta DAN_WALLET_CHAVE') }())
            ficheiroDados.withInputStream { dados.load(it) }
            storeFile new File(ficheiroDados.parentFile, dados.getProperty('ficheiro'))
            storePassword dados.getProperty('senha')
            keyAlias dados.getProperty('nome')
            keyPassword dados.getProperty('senha')
        }`;

function trocar(texto, procura, novo) {
  if (!procura.test(texto)) throw new Error(`assinatura.js: o build.gradle do Expo mudou e não encontro ${procura}`);
  return texto.replace(procura, novo);
}

module.exports = function comAssinatura(config) {
  return withAppBuildGradle(config, (c) => {
    let gradle = trocar(c.modResults.contents, /signingConfigs \{/, `signingConfigs {${CONFIGURACAO}`);
    gradle = trocar(gradle, /(buildTypes \{[\s\S]*?release \{[\s\S]*?signingConfig signingConfigs\.)debug/, '$1real');
    c.modResults.contents = gradle;
    return c;
  });
};
