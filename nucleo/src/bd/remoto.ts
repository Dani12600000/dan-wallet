import { total, type Quantidades } from '../carteira';
import { diaDe, mudarDia } from '../datas';
import { DENOMINACOES, formatarEuros } from '../dinheiro';
import type { Ref, RegistoRemoto } from '../remoto';
import { problemaDaTroca, propor, type Direcao, type Troca } from '../troca';
import type { Bd } from './bd';
import { gravarMovimento, gravarRecontagem, lerCarteira } from './carteira';
import { lerContas } from './contas';
import { acrescentarExtra, criarDivida, direcaoAoEmprestar, direcaoAoPagar, lerDivida, registarPagamento, type Divida } from './dividas';
import { apagarRegisto, conferir, editarRegisto, lerCarteiraAntes, lerDetalhe, type DetalheRegisto } from './historico';

const MUDOU = 'Isto mudou no telemóvel entretanto. Vê como está agora e faz outra vez.';

/**
 * Grava um pedido feito no computador, com a data em que lá foi feito. Devolve a
 * ação que criou, se criou alguma, ou null se já tinha entrado. Se não bater
 * certo com o que está gravado agora, dá erro e não grava nada.
 */
export async function gravarRemoto(bd: Bd, pedido: RegistoRemoto, agora: number): Promise<{ acaoId: number | null } | null> {
  return bd.transacao(async () => {
    if ((await bd.ler('SELECT 1 FROM recebido WHERE id = ?', [pedido.id])).length > 0) return null;
    // As funções de gravar abrem a sua transação; aqui já estão dentro de uma.
    const acaoId = await gravar({ ...bd, transacao: (tarefa) => tarefa() }, pedido, agora);
    // Pode ficar antes de uma recontagem, que já contou com este dinheiro.
    await conferir(bd);
    await bd.correr('INSERT INTO recebido (id, data, acao_id) VALUES (?, ?, ?)', [pedido.id, agora, acaoId]);
    return { acaoId };
  });
}

async function gravar(bd: Bd, p: RegistoRemoto, agora: number): Promise<number | null> {
  // O relógio do computador pode estar adiantado.
  const data = Math.min(p.data, agora);
  switch (p.tipo) {
    case 'gasto':
    case 'recebimento': {
      const direcao = p.tipo === 'gasto' ? 'sai' : 'entra';
      const carteira = await prepararCarteira(bd, direcao, p.valor, p.conta, p.troca, data);
      return (await gravarMovimento(bd, direcao, { valor: p.valor, descricao: p.descricao, ...carteira }, data)).acaoId;
    }
    case 'divida': {
      const { pessoa, sentido, valor, juros, descricao } = p;
      const carteira = await talvezCarteira(bd, direcaoAoEmprestar(sentido), p, data);
      const nova = { pessoa, sentido, valor, juros, descricao, dataLimite: p.dataLimite ?? undefined, ...carteira };
      return (await criarDivida(bd, nova, data)).acaoId;
    }
    case 'pagamento': {
      const divida = await exigirIgual(bd, p.divida, p.falta);
      const carteira = await talvezCarteira(bd, direcaoAoPagar(divida.sentido), p, data);
      // O computador já avisou do que é pago a mais, e o que falta não mudou.
      const opcoes = { motivo: p.descricao || undefined, excessoComoDivida: true, ...carteira };
      return (await registarPagamento(bd, divida.id, p.valor, opcoes, data)).acaoId;
    }
    case 'extra': {
      const divida = await exigirIgual(bd, p.divida, p.falta);
      const carteira = await talvezCarteira(bd, direcaoAoEmprestar(divida.sentido), p, data);
      const opcoes = { motivo: p.descricao || undefined, juros: p.juros, ...carteira };
      return (await acrescentarExtra(bd, divida.id, p.valor, opcoes, data)).acaoId;
    }
    case 'recontagem':
      await exigirConta(bd, p.conta);
      return (await gravarRecontagem(bd, p.contadas, data, p.conta)).acaoId;
    case 'alterar': {
      const { dia, ...edicao } = p.edicao;
      const registo = await exigirRegisto(bd, p.acao, p.visto);
      if (edicao.conta !== undefined) await exigirConta(bd, edicao.conta);
      if (edicao.para !== undefined) await exigirConta(bd, edicao.para);
      await editarRegisto(bd, registo.id, { ...edicao, data: mudarDia(registo.data, dia, agora) }, agora);
      return null;
    }
    case 'apagar': {
      const registo = await exigirRegisto(bd, p.acao, p.visto);
      if (registo.levaConsigo !== p.levaConsigo) throw new Error(MUDOU);
      await apagarRegisto(bd, registo.id);
      return null;
    }
    default:
      throw new Error('Atualiza a app para gravar isto.');
  }
}

/** Como se escreve num pedido uma ação que está nesta base de dados. */
export async function refDaAcao(bd: Bd, acaoId: number): Promise<Ref> {
  const [pedido] = await bd.ler<{ id: string }>('SELECT id FROM recebido WHERE acao_id = ?', [acaoId]);
  return pedido?.id ?? acaoId;
}

/** O número de uma ação nesta base de dados, ou null se não existir. */
export async function acaoDaRef(bd: Bd, ref: Ref): Promise<number | null> {
  const [acao] = await bd.ler<{ id: number }>(
    typeof ref === 'number'
      ? 'SELECT id FROM acao WHERE id = ?'
      : 'SELECT a.id FROM acao a JOIN recebido r ON r.acao_id = a.id WHERE r.id = ?',
    [ref],
  );
  return acao?.id ?? null;
}

/** A dívida que uma ação criou. */
export async function dividaDaRef(bd: Bd, ref: Ref): Promise<Divida | null> {
  const [linha] = await bd.ler<{ id: number }>("SELECT divida_id AS id FROM divida_registo WHERE acao_id = ? AND tipo = 'inicial'", [
    await acaoDaRef(bd, ref),
  ]);
  return linha ? lerDivida(bd, linha.id) : null;
}

/** O que se vê num registo. Se mudar, o que se pediu a olhar para ele já não vale. */
export function marcaDoRegisto(r: DetalheRegisto): string {
  const quantas = (q: Quantidades = {}) => DENOMINACOES.map((d) => q[d] ?? 0).join('.');
  return JSON.stringify([
    r.tipo,
    diaDe(r.data),
    r.descricao,
    r.conta.id,
    r.transferencia && [r.transferencia.para.id, r.transferencia.valor],
    r.divida && [r.divida.pessoa, r.divida.sentido, r.divida.descricao, r.divida.valor, r.divida.juros],
    r.dataLimite,
    r.troca && [quantas(r.troca.sai), quantas(r.troca.entra)],
    r.contagem && quantas(r.contagem),
  ]);
}

async function exigirIgual(bd: Bd, ref: Ref, falta: number): Promise<Divida> {
  const divida = await dividaDaRef(bd, ref);
  if (!divida) throw new Error('Esta dívida já não existe.');
  if (divida.falta !== falta) throw new Error(MUDOU);
  return divida;
}

async function exigirRegisto(bd: Bd, ref: Ref, visto: string): Promise<DetalheRegisto> {
  const id = await acaoDaRef(bd, ref);
  const registo = id === null ? null : await lerDetalhe(bd, id);
  if (!registo) throw new Error('Este registo já não existe.');
  if (marcaDoRegisto(registo) !== visto) throw new Error(MUDOU);
  return registo;
}

async function exigirConta(bd: Bd, conta: number): Promise<void> {
  if (!(await lerContas(bd)).some((c) => c.id === conta)) throw new Error('Esta conta já não existe.');
}

function talvezCarteira(
  bd: Bd,
  direcao: Direcao,
  { valor, conta, troca }: { valor: number; conta: number | null; troca?: Troca },
  data: number,
) {
  return conta === null ? {} : prepararCarteira(bd, direcao, valor, conta, troca, data);
}

async function prepararCarteira(
  bd: Bd,
  direcao: Direcao,
  valor: number,
  conta: number,
  escolhida: Troca | undefined,
  data: number,
): Promise<{ troca: Troca; conta: number; antes: Quantidades }> {
  await exigirConta(bd, conta);
  const antes = await lerCarteiraAntes(bd, data, Number.MAX_SAFE_INTEGER);
  const [recontagem] = await bd.ler("SELECT 1 FROM acao WHERE tipo = 'recontagem' AND data > ? LIMIT 1", [data]);
  // Sem uma recontagem depois, o que sair tem de ainda lá estar agora.
  const disponiveis = recontagem ? antes : menorDe(antes, await lerCarteira(bd));
  const troca = escolhida ?? propor(direcao, valor, disponiveis);
  if (!troca) throw new Error(`Só havia ${formatarEuros(total(disponiveis))} na carteira.`);
  const problema = problemaDaTroca(direcao, valor, troca, disponiveis);
  if (problema) throw new Error(problema);
  return { troca, conta, antes };
}

function menorDe(a: Quantidades, b: Quantidades): Quantidades {
  return Object.fromEntries(DENOMINACOES.map((d) => [d, Math.min(a[d] ?? 0, b[d] ?? 0)]));
}
