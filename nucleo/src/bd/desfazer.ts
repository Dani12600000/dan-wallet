import type { Bd } from './bd';

/**
 * Apaga a última ação e tudo o que ela gravou, na carteira e nas dívidas. Só
 * aceita a última: as anteriores podem ter outras que dependem delas.
 */
export async function desfazer(bd: Bd, acaoId: number): Promise<void> {
  await bd.transacao(async () => {
    const [ultima] = await bd.ler<{ id: number | null }>('SELECT MAX(id) AS id FROM acao');
    if (ultima?.id !== acaoId) throw new Error('Já não é a última ação, por isso não a posso desfazer.');

    await bd.correr('DELETE FROM acao WHERE id = ?', [acaoId]);
    await bd.executar(`
      DELETE FROM divida WHERE id NOT IN (SELECT divida_id FROM divida_registo);
      DELETE FROM pessoa WHERE id NOT IN (SELECT pessoa_id FROM divida);`);
  });
}
