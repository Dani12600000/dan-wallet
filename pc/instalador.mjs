/**
 * Junta o programa num só ficheiro e faz os instaladores do sistema onde corre:
 *   node instalador.mjs            (instaladores, em pc/instaladores)
 *   node instalador.mjs --pasta    (só o programa, sem instalador)
 *   node instalador.mjs --preparar (só junta o código em pronto/, para os testes)
 *   node instalador.mjs --abrir    (abre-o logo, para experimentar)
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build as juntar } from 'esbuild';

const requer = createRequire(import.meta.url);
const aqui = (caminho) => fileURLToPath(new URL(caminho, import.meta.url));
const lerJson = (caminho) => JSON.parse(readFileSync(aqui(caminho), 'utf8'));
const { nome, versao: version } = lerJson('../app/nome.json');
const pronto = aqui('pronto');

rmSync(pronto, { recursive: true, force: true });
mkdirSync(pronto);
await juntar({
  entryPoints: [aqui('src/janela.ts')],
  outfile: `${pronto}/janela.js`,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['electron'],
  minifySyntax: true,
  legalComments: 'linked',
});
// O SQLite vai à parte, e o sql.js procura-o ao lado do programa.
copyFileSync(requer.resolve('sql.js/dist/sql-wasm.wasm'), `${pronto}/sql-wasm.wasm`);
copyFileSync(aqui('../app/assets/icone.png'), `${pronto}/icone.png`);
writeFileSync(
  `${pronto}/package.json`,
  JSON.stringify({
    name: 'dan-wallet',
    productName: nome,
    version,
    description: 'O dinheiro da carteira e as dívidas, no computador',
    author: { name: 'Dani12600000', email: 'Dani12600000@users.noreply.github.com' },
    homepage: 'https://github.com/Dani12600000/dan-wallet',
    main: 'janela.js',
  }),
);

if (process.argv.includes('--preparar')) process.exit(0);
if (process.argv.includes('--abrir')) {
  const { status } = spawnSync(requer('electron'), [pronto], { stdio: 'inherit' });
  process.exit(status ?? 1);
}

const { build: empacotar } = await import('electron-builder');
await empacotar({
  projectDir: aqui('.'),
  dir: process.argv.includes('--pasta'),
  publish: 'never',
  config: {
    appId: 'pt.dan.wallet.pc',
    productName: nome,
    copyright: nome,
    electronVersion: requer('electron/package.json').version,
    // Onde o programa instalado procura versões novas (src/atualizar.ts).
    publish: { provider: 'github', owner: 'Dani12600000', repo: 'dan-wallet' },
    directories: { app: 'pronto', output: 'instaladores' },
    icon: aqui('../app/assets/icone.png'),
    electronLanguages: ['pt-PT', 'pt_PT', 'en-US', 'en'],
    // Já vai tudo junto em janela.js: sem isto, levava também as ferramentas de desenvolvimento.
    beforeBuild: async () => false,
    // O instalado só corre o que vem com ele, e não serve para correr outros programas.
    electronFuses: {
      runAsNode: false,
      enableNodeOptionsEnvironmentVariable: false,
      enableNodeCliInspectArguments: false,
      onlyLoadAppFromAsar: true,
    },
    win: { target: 'nsis' },
    // Instala só para quem o abre, sem pedir a palavra-passe de administrador.
    nsis: { oneClick: true, perMachine: false, artifactName: 'Dan-Wallet-${version}-windows.${ext}', deleteAppDataOnUninstall: false },
    linux: {
      target: ['deb', 'AppImage'],
      category: 'Office',
      maintainer: 'Dani12600000 <Dani12600000@users.noreply.github.com>',
      artifactName: 'Dan-Wallet-${version}-linux.${ext}',
    },
    // Sem conta paga da Apple. Nos Mac com chip M, nada corre sem pelo menos esta assinatura local.
    mac: {
      target: [{ target: 'dmg', arch: ['arm64', 'x64'] }],
      category: 'public.app-category.finance',
      identity: '-',
      // Sem esta frase, o Mac fecha o programa assim que ele procura o telemóvel.
      extendInfo: { NSBluetoothAlwaysUsageDescription: 'Para se ligar ao teu telemóvel quando a rede falha.' },
      artifactName: 'Dan-Wallet-${version}-mac-${arch}.${ext}',
    },
  },
});
