import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';
import { startActivityAsync } from 'expo-intent-launcher';
import { useFocusEffect } from 'expo-router';
import { fetch } from 'expo/fetch';
import { useCallback, useState } from 'react';
import { ULTIMA_RELEASE, lerVersaoNova, type VersaoNova } from 'nucleo';
import { versao } from '../nome.json';

const TEMPO_MAXIMO = 15_000;
const MINUTO = 60_000;
/** FLAG_GRANT_READ_URI_PERMISSION: deixa o instalador do Android ler o ficheiro. */
const DEIXAR_LER = 1;

const { usoReal, simularAtualizacoes } = (Constants.expoConfig?.extra ?? {}) as { usoReal?: boolean; simularAtualizacoes?: string };
const endereco = usoReal ? ULTIMA_RELEASE : simularAtualizacoes;

let conhecida: VersaoNova | null = null;
let proxima = 0;

/** Pergunta ao GitHub qual é a última versão. Não leva dados nenhuns da carteira. */
export async function procurarVersao(): Promise<VersaoNova | null> {
  if (!endereco) return null;
  // Se falhar, não insiste a cada ecrã que se abre.
  proxima = Date.now() + 15 * MINUTO;
  const limite = new AbortController();
  const relogio = setTimeout(() => limite.abort(), TEMPO_MAXIMO);
  try {
    const resposta = await fetch(endereco, { signal: limite.signal });
    // Sem nenhuma versão publicada, o GitHub responde 404.
    if (!resposta.ok && resposta.status !== 404) throw new Error(`O GitHub respondeu com um erro (${resposta.status}).`);
    conhecida = resposta.ok ? lerVersaoNova(await resposta.json(), versao) : null;
    proxima = Date.now() + 12 * 60 * MINUTO;
    return conhecida;
  } finally {
    clearTimeout(relogio);
  }
}

/** A versão nova, se houver. Procura-a em segundo plano e, sem internet, não diz nada. */
export function useVersaoNova(): VersaoNova | null {
  const [nova, setNova] = useState(conhecida);
  useFocusEffect(
    useCallback(() => {
      if (Date.now() < proxima) return setNova(conhecida);
      procurarVersao().then(setNova, () => undefined);
    }, []),
  );
  return nova;
}

/** Descarrega a app nova e abre a instalação do Android, que confirma se vem assinada com a mesma chave. */
export async function instalarVersao({ apk }: VersaoNova, aoAvancar: (parte: number) => void): Promise<void> {
  if (!apk) throw new Error('Esta versão ainda não tem o ficheiro para o telemóvel. Tenta mais tarde.');
  const destino = new File(Paths.cache, 'dan-wallet.apk');
  const ficheiro = await File.downloadFileAsync(apk.url, destino, {
    idempotent: true,
    onProgress: ({ bytesWritten, totalBytes }) => aoAvancar(bytesWritten / (totalBytes > 0 ? totalBytes : apk.tamanho || Infinity)),
  });
  if (apk.tamanho && ficheiro.size !== apk.tamanho) throw new Error('O ficheiro não chegou completo. Tenta outra vez.');
  await startActivityAsync('android.intent.action.VIEW', {
    data: await getContentUriAsync(ficheiro.uri),
    type: 'application/vnd.android.package-archive',
    flags: DEIXAR_LER,
  });
}
