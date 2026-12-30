import { getDocumentAsync } from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
import { carimbo, prepararCopia, resumirDados, substituirDados, type ResumoDados } from 'nucleo';
import { abrirCopia, type BdDaApp } from './bd/ligacao';

/** As cópias feitas antes de cada reposição ficam aqui, dentro da app. */
const pastaAnteriores = () => new Directory(Paths.document, 'antes-de-repor');

async function escrever(pasta: Directory, bytes: Uint8Array): Promise<File> {
  pasta.create({ intermediates: true, idempotent: true });
  const ficheiro = new File(pasta, `carteira-${carimbo(Date.now())}.db`);
  ficheiro.create({ overwrite: true });
  await ficheiro.write(bytes);
  if (ficheiro.size !== bytes.length) throw new Error('A cópia não ficou completa. Vê se tens espaço no telemóvel.');
  return ficheiro;
}

/** Abre o menu de partilha do Android com uma cópia completa dos dados. */
export async function partilharCopia(bd: BdDaApp): Promise<void> {
  const pasta = new Directory(Paths.cache, 'partilhar');
  if (pasta.exists) pasta.delete();
  const ficheiro = await escrever(pasta, await bd.exportar());
  try {
    await shareAsync(ficheiro.uri, { mimeType: 'application/octet-stream', dialogTitle: 'Guardar cópia' });
  } catch (e) {
    // Se o Android fechar o menu à força, a biblioteca fica à espera dele até a app reiniciar.
    if (String(e).includes('Another share request')) {
      throw new Error('O menu de partilha do Android ficou preso. Fecha a app por completo, volta a abri-la e tenta outra vez.');
    }
    throw e;
  }
}

export interface CopiaLida {
  copia: BdDaApp;
  resumo: ResumoDados;
}

/** Deixa escolher um ficheiro. Devolve null se a escolha for cancelada. */
export async function escolherCopia(): Promise<CopiaLida | null> {
  const escolha = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (escolha.canceled) return null;
  const temporario = new File(escolha.assets[0]!.uri);
  try {
    return await lerCopia(temporario);
  } finally {
    temporario.delete();
  }
}

/** A cópia feita antes da última reposição, se houver. */
export function ultimaAnterior(): File | null {
  const pasta = pastaAnteriores();
  if (!pasta.exists) return null;
  const ficheiros = pasta.list().filter((f): f is File => f instanceof File && f.size > 0);
  return ficheiros.sort((a, b) => a.name.localeCompare(b.name)).at(-1) ?? null;
}

export async function lerCopia(ficheiro: File): Promise<CopiaLida> {
  const copia = await abrirCopia(await ficheiro.bytes()).catch(() => {
    throw new Error('Este ficheiro não é uma cópia desta app, ou está danificado.');
  });
  try {
    await prepararCopia(copia);
    return { copia, resumo: await resumirDados(copia) };
  } catch (e) {
    await copia.fechar();
    throw e;
  }
}

/** Guarda primeiro o estado atual. Se isso falhar, não substitui nada. */
export async function repor(bd: BdDaApp, { copia }: CopiaLida): Promise<void> {
  await escrever(pastaAnteriores(), await bd.exportar());
  await substituirDados(bd, copia);
  await copia.fechar();
}
