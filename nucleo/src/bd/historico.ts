import { diferenca, saoValidas, type Quantidades } from '../carteira';
import { lerCategoria, type Categoria } from '../categorias';
import { formatarDataHora } from '../datas';
import { formatarEuros, nomeDenominacao, type Centimos, type Denominacao } from '../dinheiro';
import { dividirPagamento, type Sentido, type TipoRegisto } from '../dividas';
import { refazerCarteira, tituloDoItem, type ItemHistorico, type PassoCarteira } from '../historico';
import type { Direcao, Troca } from '../troca';
import type { Bd } from './bd';
import { inserirContagem, inserirLinhas, mexerNaCarteira } from './carteira';
import { conferirTransferencia } from './contas';
import { ErroExcesso, criarContraria, direcaoAoEmprestar, direcaoAoPagar, exigirValor, inserirJuros, lerDivida } from './dividas';

interface LinhaRegisto {
  acaoId: number;
  dividaId: number;
  tipo: TipoRegisto;
  valor: Centimos;
  juros: 0 | 1;
  sentido: Sentido;
  descricao: string | null;
  pessoaId: number;
  pessoa: string;
}

type LinhaAcao = Omit<ItemHistorico, 'divida' | 'conta' | 'transferencia'> & {
  contaId: number;
  conta: string;
  paraId: number | null;
  para: string | null;
  valor: Centimos | null;
};

/** Do mais recente para o mais antigo. Com `id`, só essa ação. */
export async function lerHistorico(bd: Bd, id?: number): Promise<ItemHistorico[]> {
  const parametros = id === undefined ? [] : [id];
  const acoes = await bd.ler<LinhaAcao>(
    `SELECT a.id, a.tipo, a.descricao, a.data, a.alterada_em AS alteradaEm, a.categoria, a.valor,
            c.id AS contaId, c.nome AS conta, p.id AS paraId, p.nome AS para,
            (SELECT SUM(l.denominacao * l.diferenca) FROM acao_linha l WHERE l.acao_id = a.id) AS carteira
     FROM acao a JOIN conta c ON c.id = a.conta_id LEFT JOIN conta p ON p.id = a.para_conta_id
     ${id === undefined ? '' : 'WHERE a.id = ?'} ORDER BY a.data DESC, a.id DESC`,
    parametros,
  );
  const registos = await bd.ler<LinhaRegisto>(
    `SELECT r.acao_id AS acaoId, r.divida_id AS dividaId, r.tipo, r.valor, r.juros, d.sentido, d.descricao,
            p.id AS pessoaId, p.nome AS pessoa
     FROM divida_registo r JOIN divida d ON d.id = r.divida_id JOIN pessoa p ON p.id = d.pessoa_id
     ${id === undefined ? '' : 'WHERE r.acao_id = ?'} ORDER BY r.id`,
    parametros,
  );

  const dividas = new Map<number, NonNullable<ItemHistorico['divida']>>();
  // O primeiro registo de cada ação é o principal; os juros e o excesso vêm depois.
  for (const r of registos) {
    let divida = dividas.get(r.acaoId);
    if (!divida) {
      const { dividaId, pessoaId, pessoa, sentido, descricao } = r;
      divida = { id: dividaId, pessoaId, pessoa, sentido, descricao, valor: 0, juros: 0 };
      dividas.set(r.acaoId, divida);
    }
    divida[r.juros ? 'juros' : 'valor'] += r.valor;
  }
  return acoes.map(({ contaId, conta, paraId, para, valor, ...a }) => ({
    ...a,
    categoria: lerCategoria(a.categoria),
    conta: { id: contaId, nome: conta },
    transferencia: paraId === null ? null : { para: { id: paraId, nome: para! }, valor: valor! },
    divida: dividas.get(a.id) ?? null,
  }));
}

export interface DetalheRegisto extends ItemHistorico {
  /** AAAA-MM-DD, só numa dívida nova. */
  dataLimite: string | null;
  troca: Troca | null;
  contagem: Quantidades | null;
  /** O que havia na carteira imediatamente antes. */
  carteiraAntes: Quantidades;
  /** Quantos outros registos desaparecem se este for apagado. */
  levaConsigo: number;
}

export async function lerDetalhe(bd: Bd, id: number): Promise<DetalheRegisto | null> {
  const [item] = await lerHistorico(bd, id);
  if (!item) return null;
  const linhas = await lerQuantidades(bd, 'SELECT denominacao, diferenca AS n FROM acao_linha WHERE acao_id = ?', [id]);
  const contagem = await lerQuantidades(bd, 'SELECT denominacao, quantidade AS n FROM contagem_linha WHERE acao_id = ?', [id]);
  const divida = item.divida && (await lerDivida(bd, item.divida.id));
  const mexeu = item.tipo !== 'recontagem' && Object.keys(linhas).length > 0;
  return {
    ...item,
    dataLimite: item.tipo === 'divida_nova' ? (divida?.dataLimite ?? null) : null,
    troca: mexeu ? separar(linhas) : null,
    contagem: item.tipo === 'recontagem' ? contagem : null,
    carteiraAntes: await lerCarteiraAntes(bd, item.data, id),
    levaConsigo: (await acoesLigadas(bd, id)).length - 1,
  };
}

export interface Edicao {
  data: number;
  /** Num registo de dívida nova é a descrição da dívida; nos outros, o motivo. */
  descricao: string;
  /** Não se usa numa recontagem. */
  valor?: Centimos;
  juros?: Centimos;
  dataLimite?: string | null;
  /** Sem ela, o registo não mexe na carteira. Obrigatória em Gastei e Recebi. */
  troca?: Troca | null;
  /** De que conta é o dinheiro. Sem ela, fica como estava. */
  conta?: number;
  /** Só numa transferência. */
  para?: number;
  contagem?: Quantidades;
  excessoComoDivida?: boolean;
  /** Só num gasto. Sem ela, fica como estava. */
  categoria?: Categoria | null;
}

/** Altera um registo e refaz o que depende dele. Se algo deixar de bater certo, não grava nada. */
export async function editarRegisto(bd: Bd, id: number, edicao: Edicao, agora: number): Promise<void> {
  if (!Number.isSafeInteger(edicao.data) || edicao.data > agora) throw new Error('A data não pode ser no futuro.');
  await bd.transacao(async () => {
    const [item] = await lerHistorico(bd, id);
    if (!item) throw new Error('Este registo já não existe.');
    const nova = item.tipo === 'divida_nova';
    const descricao = edicao.descricao.trim() || null;
    await bd.correr('UPDATE acao SET descricao = ?, data = ?, alterada_em = ? WHERE id = ?', [
      nova ? null : descricao,
      edicao.data,
      agora,
      id,
    ]);

    const conta = edicao.conta ?? item.conta.id;
    if (item.transferencia) {
      const para = edicao.para ?? item.transferencia.para.id;
      const novo = edicao.valor ?? 0;
      conferirTransferencia(conta, para, novo);
      await bd.correr('UPDATE acao SET conta_id = ?, para_conta_id = ?, valor = ? WHERE id = ?', [conta, para, novo, id]);
      return;
    }
    await bd.correr('UPDATE acao SET conta_id = ? WHERE id = ?', [conta, id]);

    if (item.tipo === 'recontagem') {
      if (!edicao.contagem || !saoValidas(edicao.contagem)) {
        throw new Error('As quantidades têm de ser números inteiros, sem negativos.');
      }
      await bd.correr('DELETE FROM contagem_linha WHERE acao_id = ?', [id]);
      await inserirContagem(bd, id, edicao.contagem);
      return conferir(bd);
    }

    const valor = edicao.valor ?? 0;
    exigirValor(valor);
    if (item.divida) {
      if (nova) {
        await bd.correr('UPDATE divida SET descricao = ?, data_limite = ? WHERE id = ?', [
          descricao,
          edicao.dataLimite ?? null,
          item.divida.id,
        ]);
      }
      if (item.tipo === 'divida_pagamento') await editarPagamento(bd, id, item.divida.id, valor, !!edicao.excessoComoDivida);
      else await editarValor(bd, id, item.divida.id, valor, edicao.juros ?? 0);
    } else if (!edicao.troca) {
      throw new Error('Faltam as notas e moedas.');
    }
    if (item.tipo === 'gasto' && edicao.categoria !== undefined) {
      await bd.correr('UPDATE acao SET categoria = ? WHERE id = ?', [lerCategoria(edicao.categoria), id]);
    }

    // Primeiro sem as notas deste registo, para saber o que havia na carteira na data nova.
    await bd.correr('DELETE FROM acao_linha WHERE acao_id = ?', [id]);
    if (edicao.troca) {
      await refazerAcertos(bd);
      const antes = await lerCarteiraAntes(bd, edicao.data, id);
      try {
        await mexerNaCarteira(bd, id, direcaoDoItem(item), valor, { troca: edicao.troca, conta, antes });
      } catch (e) {
        if (edicao.data === item.data || !(e instanceof Error)) throw e;
        throw new Error(`Com a data de ${formatarDataHora(edicao.data)}: ${e.message}`);
      }
    }
    await conferir(bd);
  });
}

/** Apaga um registo. Se criou uma dívida, vai a dívida toda. */
export async function apagarRegisto(bd: Bd, id: number): Promise<void> {
  await bd.transacao(async () => apagarAcoes(bd, await acoesLigadas(bd, id)));
}

/** Chama-se dentro de uma transação. */
export async function apagarAcoes(bd: Bd, ids: readonly number[]): Promise<void> {
  for (const id of ids) await bd.correr('DELETE FROM acao WHERE id = ?', [id]);
  await bd.executar(`
    DELETE FROM divida WHERE id NOT IN (SELECT divida_id FROM divida_registo);
    DELETE FROM pessoa WHERE id NOT IN (SELECT pessoa_id FROM divida);`);
  await conferir(bd);
}

/** Se o dinheiro do registo sai da carteira ou entra nela. */
export function direcaoDoItem({ tipo, divida }: Pick<ItemHistorico, 'tipo' | 'divida'>): Direcao {
  if (!divida) return tipo === 'gasto' ? 'sai' : 'entra';
  return tipo === 'divida_pagamento' ? direcaoAoPagar(divida.sentido) : direcaoAoEmprestar(divida.sentido);
}

/** A ação e as que ficavam sem dívida se ela desaparecesse. */
async function acoesLigadas(bd: Bd, id: number): Promise<number[]> {
  const linhas = await bd.ler<{ id: number }>(
    `WITH RECURSIVE ligadas (id) AS (
       VALUES (?)
       UNION
       SELECT outro.acao_id
       FROM ligadas
       JOIN divida_registo inicial ON inicial.acao_id = ligadas.id AND inicial.tipo = 'inicial'
       JOIN divida_registo outro ON outro.divida_id = inicial.divida_id
     )
     SELECT id FROM ligadas`,
    [id],
  );
  return linhas.map((l) => l.id);
}

async function editarValor(bd: Bd, acaoId: number, dividaId: number, valor: Centimos, juros: Centimos): Promise<void> {
  await bd.correr('UPDATE divida_registo SET valor = ? WHERE acao_id = ? AND juros = 0', [valor, acaoId]);
  await bd.correr('DELETE FROM divida_registo WHERE acao_id = ? AND juros = 1', [acaoId]);
  if (juros) await inserirJuros(bd, dividaId, acaoId, juros);
}

async function editarPagamento(bd: Bd, acaoId: number, dividaId: number, valor: Centimos, excessoComoDivida: boolean) {
  const divida = (await lerDivida(bd, dividaId))!;
  const [atual] = await bd.ler<{ valor: Centimos }>(
    "SELECT valor FROM divida_registo WHERE acao_id = ? AND tipo = 'pagamento'",
    [acaoId],
  );
  const [contraria] = await bd.ler<{ id: number; outros: number }>(
    `SELECT r.divida_id AS id, (SELECT COUNT(*) FROM divida_registo o WHERE o.divida_id = r.divida_id) - 1 AS outros
     FROM divida_registo r WHERE r.acao_id = ? AND r.tipo = 'inicial'`,
    [acaoId],
  );
  const semEste = divida.falta + atual!.valor;
  const { abate, excesso } = dividirPagamento(semEste, valor);
  if (excesso > 0 && !contraria && !excessoComoDivida) throw new ErroExcesso(semEste, excesso);

  await bd.correr("UPDATE divida_registo SET valor = ? WHERE acao_id = ? AND tipo = 'pagamento'", [abate, acaoId]);
  if (contraria && excesso > 0) {
    await bd.correr("UPDATE divida_registo SET valor = ? WHERE acao_id = ? AND tipo = 'inicial'", [excesso, acaoId]);
  } else if (contraria) {
    if (contraria.outros > 0) {
      throw new Error('O que foi pago a mais ficou numa dívida ao contrário, que já tem outros registos. Apaga-os primeiro.');
    }
    await bd.correr('DELETE FROM divida WHERE id = ?', [contraria.id]);
  } else if (excesso > 0) {
    await criarContraria(bd, divida, acaoId, excesso);
  }
}

/** Refaz os acertos das recontagens e confirma que nada ficou negativo nem pago a mais. */
export async function conferir(bd: Bd): Promise<void> {
  const negativo = await refazerAcertos(bd);
  if (negativo) {
    const [item] = await lerHistorico(bd, negativo.id);
    throw new Error(
      `Ficavas com ${negativo.quantidade} de ${nomeDenominacao(negativo.denominacao)} em "${tituloDoItem(item!)}", ` +
        `de ${formatarDataHora(item!.data)}. Muda ou apaga primeiro esse registo.`,
    );
  }
  const [aMais] = await bd.ler<{ pessoa: string; excesso: Centimos }>(
    `SELECT p.nome AS pessoa, -SUM(CASE r.tipo WHEN 'pagamento' THEN -r.valor ELSE r.valor END) AS excesso
     FROM divida d JOIN pessoa p ON p.id = d.pessoa_id JOIN divida_registo r ON r.divida_id = d.id
     GROUP BY d.id HAVING excesso > 0`,
  );
  if (aMais) {
    throw new Error(
      `A dívida de ${aMais.pessoa} ficava com ${formatarEuros(aMais.excesso)} pagos a mais. Muda ou apaga primeiro um pagamento.`,
    );
  }
}

async function refazerAcertos(bd: Bd) {
  const passos = new Map<number, PassoCarteira>();
  const acoes = await bd.ler<{ id: number; tipo: string }>('SELECT id, tipo FROM acao ORDER BY data, id');
  for (const { id, tipo } of acoes) passos.set(id, { id, mudou: {}, contagem: tipo === 'recontagem' ? {} : null });

  type Linha = { id: number; denominacao: Denominacao; n: number };
  for (const l of await bd.ler<Linha>('SELECT acao_id AS id, denominacao, diferenca AS n FROM acao_linha')) {
    passos.get(l.id)!.mudou[l.denominacao] = l.n;
  }
  for (const l of await bd.ler<Linha>('SELECT acao_id AS id, denominacao, quantidade AS n FROM contagem_linha')) {
    passos.get(l.id)!.contagem![l.denominacao] = l.n;
  }

  const { acertos, negativo } = refazerCarteira([...passos.values()]);
  for (const [id, acerto] of acertos) {
    if (Object.keys(diferenca(passos.get(id)!.mudou, acerto)).length === 0) continue;
    await bd.correr('DELETE FROM acao_linha WHERE acao_id = ?', [id]);
    await inserirLinhas(bd, id, acerto);
  }
  return negativo;
}

export function lerCarteiraAntes(bd: Bd, data: number, id: number): Promise<Quantidades> {
  return lerQuantidades(
    bd,
    `SELECT l.denominacao, SUM(l.diferenca) AS n FROM acao_linha l JOIN acao a ON a.id = l.acao_id
     WHERE a.id <> ? AND (a.data < ? OR (a.data = ? AND a.id < ?)) GROUP BY l.denominacao HAVING n <> 0`,
    [id, data, data, id],
  );
}

async function lerQuantidades(bd: Bd, sql: string, parametros: number[]): Promise<Quantidades> {
  const linhas = await bd.ler<{ denominacao: Denominacao; n: number }>(sql, parametros);
  return Object.fromEntries(linhas.map((l) => [l.denominacao, l.n]));
}

/** Só fica guardada a diferença: o que é negativo saiu, o que é positivo entrou. */
function separar(linhas: Quantidades): Troca {
  const troca: Troca = { sai: {}, entra: {} };
  for (const [d, n] of Object.entries(linhas)) troca[n < 0 ? 'sai' : 'entra'][Number(d) as Denominacao] = Math.abs(n);
  return troca;
}
