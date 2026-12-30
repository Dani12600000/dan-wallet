import { diferenca, saoValidas, type Quantidades } from '../carteira';
import { DENOMINACOES, NOTA_500, type Centimos, type Denominacao } from '../dinheiro';
import { problemaDaTroca, type Direcao, type Troca } from '../troca';
import type { Bd } from './bd';

/** A carteira atual é sempre a soma de todos os movimentos. */
export async function lerCarteira(bd: Bd): Promise<Quantidades> {
  const linhas = await bd.ler<{ denominacao: Denominacao; quantidade: number }>(
    'SELECT denominacao, SUM(diferenca) AS quantidade FROM acao_linha GROUP BY denominacao HAVING SUM(diferenca) <> 0',
  );
  return Object.fromEntries(linhas.map((l) => [l.denominacao, l.quantidade]));
}

/**
 * Guarda o que foi contado e o acerto face ao que estava registado. Fica
 * registada mesmo sem diferença: confirma que a carteira estava certa.
 * Devolve o id da ação e o acerto.
 */
export async function gravarRecontagem(
  bd: Bd,
  contadas: Quantidades,
  agora: number,
): Promise<{ acaoId: number; acerto: Quantidades }> {
  if (!saoValidas(contadas)) throw new Error('As quantidades têm de ser números inteiros, sem negativos.');

  return bd.transacao(async () => {
    const acerto = diferenca(await lerCarteira(bd), contadas);
    const acaoId = await bd.correr("INSERT INTO acao (tipo, data, criada_em) VALUES ('recontagem', ?, ?)", [
      agora,
      agora,
    ]);
    await inserirContagem(bd, acaoId, contadas);
    await inserirLinhas(bd, acaoId, acerto);
    return { acaoId, acerto };
  });
}

/** Um gasto (`sai`) ou um recebimento (`entra`) que não tem a ver com dívidas. */
export async function gravarMovimento(
  bd: Bd,
  direcao: Direcao,
  movimento: { valor: Centimos; descricao?: string; troca: Troca },
  agora: number,
): Promise<{ acaoId: number }> {
  return bd.transacao(async () => {
    const acaoId = await bd.correr('INSERT INTO acao (tipo, descricao, data, criada_em) VALUES (?, ?, ?, ?)', [
      direcao === 'sai' ? 'gasto' : 'recebimento',
      movimento.descricao?.trim() || null,
      agora,
      agora,
    ]);
    await mexerNaCarteira(bd, acaoId, direcao, movimento.valor, movimento.troca);
    return { acaoId };
  });
}

/** Chama-se dentro da transação da ação: se a troca não bater certo, nada fica gravado. */
export async function mexerNaCarteira(
  bd: Bd,
  acaoId: number,
  direcao: Direcao,
  valor: Centimos,
  troca: Troca,
  /** O que havia antes da ação. Por omissão, o que há agora. */
  carteira?: Quantidades,
): Promise<void> {
  if (!Number.isSafeInteger(valor) || valor <= 0) throw new Error('O valor tem de ser maior do que zero.');
  const problema = problemaDaTroca(direcao, valor, troca, carteira ?? (await lerCarteira(bd)));
  if (problema) throw new Error(problema);
  await inserirLinhas(bd, acaoId, diferenca(troca.sai, troca.entra));
}

export async function inserirContagem(bd: Bd, acaoId: number, contadas: Quantidades): Promise<void> {
  for (const d of DENOMINACOES) {
    await bd.correr('INSERT INTO contagem_linha (acao_id, denominacao, quantidade) VALUES (?, ?, ?)', [
      acaoId,
      d,
      contadas[d] ?? 0,
    ]);
  }
}

export async function inserirLinhas(bd: Bd, acaoId: number, mudancas: Quantidades): Promise<void> {
  for (const d of DENOMINACOES) {
    const mudou = mudancas[d];
    if (!mudou) continue;
    await bd.correr('INSERT INTO acao_linha (acao_id, denominacao, diferenca) VALUES (?, ?, ?)', [acaoId, d, mudou]);
  }
}

/** A última escolha de "Mexeu na minha carteira", para não a repetir em cada dívida. */
export async function lerMexeCarteira(bd: Bd): Promise<boolean> {
  return (await lerDefinicao(bd, 'mexe_carteira')) === '1';
}

export async function gravarMexeCarteira(bd: Bd, mexe: boolean): Promise<void> {
  await bd.transacao(() => gravarDefinicao(bd, 'mexe_carteira', mexe ? '1' : '0'));
}

async function lerDefinicao(bd: Bd, chave: string): Promise<string | undefined> {
  const [linha] = await bd.ler<{ valor: string }>('SELECT valor FROM definicao WHERE chave = ?', [chave]);
  return linha?.valor;
}

async function gravarDefinicao(bd: Bd, chave: string, valor: string): Promise<void> {
  await bd.correr(
    'INSERT INTO definicao (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor',
    [chave, valor],
  );
}

export async function lerMostrar500(bd: Bd): Promise<boolean> {
  return (await lerDefinicao(bd, 'mostrar_500')) === '1';
}

/** Não deixa esconder a nota de 500 € enquanto houver alguma, para o total não parecer errado. */
export async function gravarMostrar500(bd: Bd, mostrar: boolean): Promise<void> {
  await bd.transacao(async () => {
    if (!mostrar && (await lerCarteira(bd))[NOTA_500]) {
      throw new Error('Ainda tens notas de 500 € na carteira. Só as podes esconder quando não tiveres nenhuma.');
    }
    await gravarDefinicao(bd, 'mostrar_500', mostrar ? '1' : '0');
  });
}
