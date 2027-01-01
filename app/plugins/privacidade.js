const { withMainActivity } = require('expo/config-plugins');

/** O aviso de que a app deixou de estar à frente só chega ao MainActivity (Android 10 ou mais recente). */
const AVISO = `
  override fun onTopResumedActivityChanged(aFrente: Boolean) {
    super.onTopResumedActivityChanged(aFrente)
    pt.dan.privacidade.Tampa.mudar(this, aFrente)
  }
`;

module.exports = (config) =>
  withMainActivity(config, (config) => {
    const inicio = /class MainActivity : ReactActivity\(\) \{\n/;
    if (!inicio.test(config.modResults.contents)) throw new Error('O MainActivity mudou: rever plugins/privacidade.js');
    config.modResults.contents = config.modResults.contents.replace(inicio, (linha) => linha + AVISO);
    return config;
  });
