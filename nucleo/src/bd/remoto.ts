import { total, type Quantidades } from '../carteira';
import { DENOMINACOES, formatarEuros } from '../dinheiro';
import type { RegistoRemoto } from '../remoto';
import { propor, type Direcao, type Troca } from '../troca';
import type { Bd } from './bd';
import { gravarMovimento, lerCarteira } from './carteira';
import { lerContas } from './contas';
import { criarDivida, direcaoAoEmprestar } from './dividas';
import { conferir, lerCarteiraAntes } from './historico';

/**
 * Grava um registo feito no computador, com a data em que lá foi feito e as
 * notas e moedas que a app propõe. Devolve null se já tinha entrado. Se não
 * bater certo, dá erro e não grava nada.
 */
export async function gravarRemoto(bd: Bd, registo: RegistoRemoto, agora: number): Promise<number | null> {
  return bd.transacao(async () => {
    if ((await bd.ler('SELECT 1 FROM recebido WHERE id = ?', [registo.id])).length > 0) return null;
    // O relógio do computador pode estar adiantado.
    const data = Math.min(registo.data, agora);
    // As funções de gravar abrem a sua transação; aqui já estão dentro de uma.
    const dentro: Bd = { ...bd, transacao: (tarefa) => tarefa() };

    const gravar = async (): Promise<number> => {
      const { valor, descricao } = registo;
      if (registo.tipo === 'divida') {
        const { pessoa, sentido, juros, conta } = registo;
        const carteira = conta === null ? null : await prepararCarteira(bd, direcaoAoEmprestar(sentido), valor, conta, data);
        const nova = { pessoa, sentido, valor, juros, descricao, dataLimite: registo.dataLimite ?? undefined, ...carteira };
        return (await criarDivida(dentro, nova, data)).acaoId;
      }
      const direcao = registo.tipo === 'gasto' ? 'sai' : 'entra';
      const carteira = await prepararCarteira(bd, direcao, valor, registo.conta, data);
      return (await gravarMovimento(dentro, direcao, { valor, descricao, ...carteira }, data)).acaoId;
    };
    const acaoId = await gravar();
    // Pode ficar antes de uma recontagem, que já contou com este dinheiro.
    await conferir(bd);
    await bd.correr('INSERT INTO recebido (id, data) VALUES (?, ?)', [registo.id, agora]);
    return acaoId;
  });
}

async function prepararCarteira(
  bd: Bd,
  direcao: Direcao,
  valor: number,
  conta: number,
  data: number,
): Promise<{ troca: Troca; conta: number; antes: Quantidades }> {
  if (!(await lerContas(bd)).some((c) => c.id === conta)) throw new Error('Esta conta já não existe.');
  const antes = await lerCarteiraAntes(bd, data, Number.MAX_SAFE_INTEGER);
  const [recontagem] = await bd.ler("SELECT 1 FROM acao WHERE tipo = 'recontagem' AND data > ? LIMIT 1", [data]);
  // Sem uma recontagem depois, o que sair tem de ainda lá estar agora.
  const disponiveis = recontagem ? antes : menorDe(antes, await lerCarteira(bd));
  const troca = propor(direcao, valor, disponiveis);
  if (!troca) throw new Error(`Só havia ${formatarEuros(total(disponiveis))} na carteira.`);
  return { troca, conta, antes };
}

function menorDe(a: Quantidades, b: Quantidades): Quantidades {
  return Object.fromEntries(DENOMINACOES.map((d) => [d, Math.min(a[d] ?? 0, b[d] ?? 0)]));
}
