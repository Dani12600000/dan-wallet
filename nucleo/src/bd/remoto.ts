import { total, type Quantidades } from '../carteira';
import { diaDe, mudarDia } from '../datas';
import { DENOMINACOES, formatarEuros } from '../dinheiro';
import type { Ref, RegistoRemoto } from '../remoto';
import { problemaDaTroca, propor, type Direcao, type Troca } from '../troca';
import type { Bd } from './bd';
import { gravarMovimento, gravarRecontagem, lerCarteira } from './carteira';
import { apagarConta, criarConta, lerContas, mudarNomeDaConta, transferir, type Conta } from './contas';
import { acrescentarExtra, criarDivida, direcaoAoEmprestar, direcaoAoPagar, lerDivida, registarPagamento, type Divida } from './dividas';
import { apagarRegisto, conferir, editarRegisto, lerCarteiraAntes, lerDetalhe, type DetalheRegisto } from './historico';

const MUDOU = 'Isto mudou no telemóvel entretanto. Vê como está agora e faz outra vez.';

/**
 * Grava um pedido feito no computador, com a data em que lá foi feito. Devolve a
 * ação que criou, se criou alguma que se possa desfazer, ou null se já tinha
 * entrado. Se não bater certo com o que está gravado agora, dá erro e não grava nada.
 */
export async function gravarRemoto(bd: Bd, pedido: RegistoRemoto, agora: number): Promise<{ acaoId: number | null } | null> {
  return bd.transacao(async () => {
    if ((await bd.ler('SELECT 1 FROM recebido WHERE id = ?', [pedido.id])).length > 0) return null;
    // As funções de gravar abrem a sua transação; aqui já estão dentro de uma.
    const { acaoId = null, contaId = null } = await gravar({ ...bd, transacao: (tarefa) => tarefa() }, pedido, agora);
    // Pode ficar antes de uma recontagem, que já contou com este dinheiro.
    await conferir(bd);
    await bd.correr('INSERT INTO recebido (id, data, acao_id, conta_id) VALUES (?, ?, ?, ?)', [pedido.id, agora, acaoId, contaId]);
    // Desfazer o dinheiro com que uma conta começou não a apagava.
    return { acaoId: contaId === null ? acaoId : null };
  });
}

async function gravar(bd: Bd, p: RegistoRemoto, agora: number): Promise<{ acaoId?: number | null; contaId?: number }> {
  // O relógio do computador pode estar adiantado.
  const data = Math.min(p.data, agora);
  switch (p.tipo) {
    case 'gasto':
    case 'recebimento': {
      const direcao = p.tipo === 'gasto' ? 'sai' : 'entra';
      const carteira = await prepararCarteira(bd, direcao, p.valor, p.conta, p.troca, data);
      return gravarMovimento(bd, direcao, { valor: p.valor, descricao: p.descricao, categoria: p.categoria, ...carteira }, data);
    }
    case 'divida': {
      const { pessoa, sentido, valor, juros, descricao } = p;
      const carteira = await talvezCarteira(bd, direcaoAoEmprestar(sentido), p, data);
      const nova = { pessoa, sentido, valor, juros, descricao, dataLimite: p.dataLimite ?? undefined, ...carteira };
      return criarDivida(bd, nova, data);
    }
    case 'pagamento': {
      const divida = await exigirIgual(bd, p.divida, p.falta);
      const carteira = await talvezCarteira(bd, direcaoAoPagar(divida.sentido), p, data);
      // O computador já avisou do que é pago a mais, e o que falta não mudou.
      const opcoes = { motivo: p.descricao || undefined, excessoComoDivida: true, ...carteira };
      return registarPagamento(bd, divida.id, p.valor, opcoes, data);
    }
    case 'extra': {
      const divida = await exigirIgual(bd, p.divida, p.falta);
      const carteira = await talvezCarteira(bd, direcaoAoEmprestar(divida.sentido), p, data);
      const opcoes = { motivo: p.descricao || undefined, juros: p.juros, ...carteira };
      return acrescentarExtra(bd, divida.id, p.valor, opcoes, data);
    }
    case 'recontagem':
      return gravarRecontagem(bd, p.contadas, data, (await exigirConta(bd, p.conta)).id);
    case 'transferencia': {
      const [de, para] = [await exigirConta(bd, p.de), await exigirConta(bd, p.para)];
      return transferir(bd, { de: de.id, para: para.id, valor: p.valor, descricao: p.descricao }, data);
    }
    case 'conta':
      return criarConta(bd, p.nome, p.valor, data);
    case 'nome_conta': {
      const { id, nome } = await exigirConta(bd, p.conta);
      if (nome !== p.antes) throw new Error(MUDOU);
      await mudarNomeDaConta(bd, id, p.nome);
      return {};
    }
    case 'apagar_conta':
      await apagarConta(bd, (await exigirConta(bd, p.conta)).id);
      return {};
    case 'alterar': {
      const { dia, conta, para, ...edicao } = p.edicao;
      const registo = await exigirRegisto(bd, p.acao, p.visto);
      const contas = {
        ...(conta !== undefined && { conta: (await exigirConta(bd, conta)).id }),
        ...(para !== undefined && { para: (await exigirConta(bd, para)).id }),
      };
      await editarRegisto(bd, registo.id, { ...edicao, ...contas, data: mudarDia(registo.data, dia, agora) }, agora);
      return {};
    }
    case 'apagar': {
      const registo = await exigirRegisto(bd, p.acao, p.visto);
      if (registo.levaConsigo !== p.levaConsigo) throw new Error(MUDOU);
      await apagarRegisto(bd, registo.id);
      return {};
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

/** A conta a que uma `Ref` se refere, ou null se já não existir. */
export async function contaDaRef(bd: Bd, ref: Ref): Promise<Conta | null> {
  const [pedido] = typeof ref === 'number' ? [{ id: ref }] : await bd.ler<{ id: number }>('SELECT conta_id AS id FROM recebido WHERE id = ?', [ref]);
  return (await lerContas(bd)).find((c) => c.id === pedido?.id) ?? null;
}

/** A dívida que uma ação criou. */
export async function dividaDaRef(bd: Bd, ref: Ref): Promise<Divida | null> {
  const [linha] = await bd.ler<{ id: number }>("SELECT divida_id AS id FROM divida_registo WHERE acao_id = ? AND tipo = 'inicial'", [
    await acaoDaRef(bd, ref),
  ]);
  return linha ? lerDivida(bd, linha.id) : null;
}

/**
 * O que se vê num registo. Se mudar, o que se pediu a olhar para ele já não vale.
 * As contas vão pelo nome: uma criada no computador tem outro número no telemóvel.
 */
export function marcaDoRegisto(r: DetalheRegisto): string {
  const quantas = (q: Quantidades = {}) => DENOMINACOES.map((d) => q[d] ?? 0).join('.');
  return JSON.stringify([
    r.tipo,
    diaDe(r.data),
    r.descricao,
    r.conta.nome,
    r.transferencia && [r.transferencia.para.nome, r.transferencia.valor],
    r.divida && [r.divida.pessoa, r.divida.sentido, r.divida.descricao, r.divida.valor, r.divida.juros],
    r.dataLimite,
    r.troca && [quantas(r.troca.sai), quantas(r.troca.entra)],
    r.contagem && quantas(r.contagem),
    // Só quando há, para os pedidos feitos antes de haver categorias continuarem a valer.
    ...(r.categoria ? [r.categoria] : []),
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

async function exigirConta(bd: Bd, ref: Ref): Promise<Conta> {
  const conta = await contaDaRef(bd, ref);
  if (!conta) throw new Error('Esta conta já não existe.');
  return conta;
}

function talvezCarteira(
  bd: Bd,
  direcao: Direcao,
  { valor, conta, troca }: { valor: number; conta: Ref | null; troca?: Troca },
  data: number,
) {
  return conta === null ? {} : prepararCarteira(bd, direcao, valor, conta, troca, data);
}

async function prepararCarteira(
  bd: Bd,
  direcao: Direcao,
  valor: number,
  ref: Ref,
  escolhida: Troca | undefined,
  data: number,
): Promise<{ troca: Troca; conta: number; antes: Quantidades }> {
  const conta = (await exigirConta(bd, ref)).id;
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
