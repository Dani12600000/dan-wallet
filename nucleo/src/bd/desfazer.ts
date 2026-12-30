import type { Bd } from './bd';
import { apagarAcoes } from './historico';

/**
 * Apaga as últimas ações e tudo o que elas gravaram, na carteira e nas dívidas.
 * Só aceita as últimas: as anteriores podem ter outras que dependem delas.
 */
export async function desfazer(bd: Bd, acaoIds: readonly number[]): Promise<void> {
  if (acaoIds.length === 0) return;
  await bd.transacao(async () => {
    const ultimas = await bd.ler<{ id: number }>('SELECT id FROM acao WHERE id >= ?', [Math.min(...acaoIds)]);
    if (ultimas.length !== acaoIds.length || !ultimas.every(({ id }) => acaoIds.includes(id))) {
      throw new Error('Já não é a última ação, por isso não a posso desfazer.');
    }
    await apagarAcoes(bd, acaoIds);
  });
}
