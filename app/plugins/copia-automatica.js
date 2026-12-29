const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

/**
 * Cópia automática do Android no Google Drive, só da base de dados e só com
 * cifra ponta a ponta. Sem ela (por exemplo, sem bloqueio de ecrã), não envia nada.
 */
const PASTA = '<include domain="file" path="SQLite/"';

// Android 12 ou superior.
const REGRAS = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup disableIfNoEncryptionCapabilities="true">
    ${PASTA} />
  </cloud-backup>
  <device-transfer>
    ${PASTA} />
  </device-transfer>
</data-extraction-rules>
`;

// Até ao Android 11.
const REGRAS_ANTIGAS = `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
  ${PASTA} requireFlags="clientSideEncryption" />
</full-backup-content>
`;

module.exports = function comCopiaAutomatica(config) {
  config = withDangerousMod(config, [
    'android',
    (c) => {
      const pasta = join(c.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      mkdirSync(pasta, { recursive: true });
      writeFileSync(join(pasta, 'regras_copia.xml'), REGRAS);
      writeFileSync(join(pasta, 'regras_copia_antigas.xml'), REGRAS_ANTIGAS);
      return c;
    },
  ]);
  return withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    app.$['android:dataExtractionRules'] = '@xml/regras_copia';
    app.$['android:fullBackupContent'] = '@xml/regras_copia_antigas';
    return c;
  });
};
