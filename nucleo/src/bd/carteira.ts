import { diferenca, saoValidas, type Quantidades } from '../carteira';
import { DENOMINACOES, NOTA_500, type Denominacao } from '../dinheiro';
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
    for (const d of DENOMINACOES) {
      await bd.correr('INSERT INTO contagem_linha (acao_id, denominacao, quantidade) VALUES (?, ?, ?)', [
        acaoId,
        d,
        contadas[d] ?? 0,
      ]);
      const mudou = acerto[d];
      if (mudou !== undefined) {
        await bd.correr('INSERT INTO acao_linha (acao_id, denominacao, diferenca) VALUES (?, ?, ?)', [
          acaoId,
          d,
          mudou,
        ]);
      }
    }
    return { acaoId, acerto };
  });
}

export async function lerMostrar500(bd: Bd): Promise<boolean> {
  const [linha] = await bd.ler<{ valor: string }>("SELECT valor FROM definicao WHERE chave = 'mostrar_500'");
  return linha?.valor === '1';
}

/** Não deixa esconder a nota de 500 € enquanto houver alguma, para o total não parecer errado. */
export async function gravarMostrar500(bd: Bd, mostrar: boolean): Promise<void> {
  await bd.transacao(async () => {
    if (!mostrar && (await lerCarteira(bd))[NOTA_500]) {
      throw new Error('Ainda tens notas de 500 € na carteira. Só as podes esconder quando não tiveres nenhuma.');
    }
    await bd.correr(
      "INSERT INTO definicao (chave, valor) VALUES ('mostrar_500', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor",
      [mostrar ? '1' : '0'],
    );
  });
}
