/** As versões publicadas no GitHub, e como saber se há uma mais recente. */
const REPOSITORIO = 'Dani12600000/dan-wallet';
export const ULTIMA_RELEASE = `https://api.github.com/repos/${REPOSITORIO}/releases/latest`;

export interface VersaoNova {
  versao: string;
  /** O que mudou, em texto simples. */
  novidades: string;
  /** Onde se descarrega à mão. */
  pagina: string;
  /** O ficheiro para o telemóvel, se a release o tiver. */
  apk: { url: string; tamanho: number } | null;
}

interface Release {
  tag_name?: unknown;
  body?: unknown;
  assets?: { name?: unknown; browser_download_url?: unknown; size?: unknown }[];
}

/** Só aceita versões completas, como 1.2.3. */
function partes(versao: string): number[] | null {
  return /^\d+\.\d+\.\d+$/.test(versao) ? versao.split('.').map(Number) : null;
}

export function eMaisRecente(versao: string, atual: string): boolean {
  const [a, b] = [partes(versao), partes(atual)];
  if (!a || !b) return false;
  const diferente = a.findIndex((n, i) => n !== b[i]);
  return diferente >= 0 && a[diferente]! > b[diferente]!;
}

/** Lê a resposta do GitHub. Devolve null se não houver nada mais recente do que o que está instalado. */
export function lerVersaoNova(resposta: unknown, atual: string): VersaoNova | null {
  const { tag_name: etiqueta, body: corpo, assets } = (resposta ?? {}) as Release;
  if (typeof etiqueta !== 'string') return null;
  const versao = etiqueta.replace(/^v/, '');
  if (!eMaisRecente(versao, atual)) return null;
  const ficheiro = (Array.isArray(assets) ? assets : []).find((f) => typeof f.name === 'string' && f.name.endsWith('.apk'));
  return {
    versao,
    novidades: typeof corpo === 'string' ? corpo.replace(/\r/g, '').trim() : '',
    pagina: `https://github.com/${REPOSITORIO}/releases/tag/v${versao}`,
    apk:
      typeof ficheiro?.browser_download_url === 'string'
        ? { url: ficheiro.browser_download_url, tamanho: Number(ficheiro.size) || 0 }
        : null,
  };
}
