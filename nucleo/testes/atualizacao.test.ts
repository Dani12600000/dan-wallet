import { expect, it } from 'vitest';
import { eMaisRecente, lerVersaoNova } from '../src';

it('compara as versões número a número', () => {
  expect(eMaisRecente('0.13.0', '0.12.9')).toBe(true);
  expect(eMaisRecente('0.10.0', '0.9.0')).toBe(true);
  expect(eMaisRecente('1.0.0', '0.99.99')).toBe(true);
  expect(eMaisRecente('0.13.0', '0.13.0')).toBe(false);
  expect(eMaisRecente('0.12.9', '0.13.0')).toBe(false);
  expect(eMaisRecente('0.14.0-teste', '0.13.0')).toBe(false);
  expect(eMaisRecente('', '0.13.0')).toBe(false);
});

const release = {
  tag_name: 'v0.14.0',
  body: '- Uma coisa\r\n- Outra\r\n',
  assets: [
    { name: 'Dan-Wallet-0.14.0-windows.exe', browser_download_url: 'https://exemplo.pt/a.exe', size: 1 },
    { name: 'Dan-Wallet-0.14.0-android.apk', browser_download_url: 'https://exemplo.pt/a.apk', size: 42 },
  ],
};

it('lê a última release do GitHub', () => {
  expect(lerVersaoNova(release, '0.13.0')).toEqual({
    versao: '0.14.0',
    novidades: '- Uma coisa\n- Outra',
    pagina: 'https://github.com/Dani12600000/dan-wallet/releases/tag/v0.14.0',
    apk: { url: 'https://exemplo.pt/a.apk', tamanho: 42 },
  });
  expect(lerVersaoNova({ ...release, assets: [] }, '0.13.0')?.apk).toBeNull();
});

it('não inventa atualizações', () => {
  expect(lerVersaoNova(release, '0.14.0')).toBeNull();
  expect(lerVersaoNova({ message: 'Not Found' }, '0.13.0')).toBeNull();
  expect(lerVersaoNova(null, '0.13.0')).toBeNull();
});
