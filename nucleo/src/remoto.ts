import type { Quantidades } from './carteira';
import type { Categoria } from './categorias';
import { formatarEuros, type Centimos } from './dinheiro';
import type { Sentido } from './dividas';
import type { Troca } from './troca';

/** Sobe quando há pedidos que uma app mais antiga não sabe gravar. */
export const VERSAO_REMOTO = 4;

/** Uma ação ou uma conta: o número dela na app ou, se foi feita no computador, o id do pedido que a criou. */
export type Ref = number | string;

/** O que o dinheiro fez à carteira. */
interface Carteira<Conta> {
  conta: Conta;
  /** Só se foi escolhida à mão. Sem ela, as notas e moedas são as que a app propõe. */
  troca?: Troca;
}

/** Null se o dinheiro não passou pela carteira. */
type TalvezCarteira = Carteira<Ref | null>;

interface NaDivida {
  /** A ação que criou a dívida. */
  divida: Ref;
  /** O que faltava pagar quando se fez o pedido. Se entretanto mudou, não entra. */
  falta: Centimos;
  pessoa: string;
  sentido: Sentido;
  valor: Centimos;
  descricao: string;
}

interface NoRegisto {
  acao: Ref;
  /** Como estava o registo quando se fez o pedido (`marcaDoRegisto`). Se entretanto mudou, não entra. */
  visto: string;
  /** Para o descrever: "Gastei 3,00 €". */
  titulo: string;
}

export interface EdicaoRemota {
  /** AAAA-MM-DD. A hora fica a que estava. */
  dia: string;
  descricao: string;
  valor?: Centimos;
  juros?: Centimos;
  dataLimite?: string | null;
  troca?: Troca | null;
  conta?: Ref;
  para?: Ref;
  contagem?: Quantidades;
  excessoComoDivida?: boolean;
  categoria?: Categoria | null;
}

/** O que se pode pedir à app a partir do computador. */
export type Pedida =
  | ({ tipo: 'gasto' | 'recebimento'; valor: Centimos; descricao: string; /** Só num gasto. */ categoria?: Categoria | null } & Carteira<Ref>)
  | ({
      tipo: 'divida';
      sentido: Sentido;
      pessoa: string;
      valor: Centimos;
      descricao: string;
      juros: Centimos;
      /** AAAA-MM-DD */
      dataLimite: string | null;
    } & TalvezCarteira)
  | ({ tipo: 'pagamento' } & NaDivida & TalvezCarteira)
  | ({ tipo: 'extra'; juros: Centimos } & NaDivida & TalvezCarteira)
  | { tipo: 'recontagem'; contadas: Quantidades; conta: Ref; total: Centimos }
  | { tipo: 'transferencia'; de: Ref; para: Ref; nomeDe: string; nomePara: string; valor: Centimos; descricao: string }
  /** `valor` sai da conta inicial. */
  | { tipo: 'conta'; nome: string; valor: Centimos }
  /** `antes` é o nome que tinha quando se fez o pedido. */
  | { tipo: 'nome_conta'; conta: Ref; antes: string; nome: string }
  | { tipo: 'apagar_conta'; conta: Ref; nome: string }
  | ({ tipo: 'alterar'; edicao: EdicaoRemota } & NoRegisto)
  | ({ tipo: 'apagar'; levaConsigo: number } & NoRegisto);

/** Um pedido feito no computador, à espera de ser gravado pela app. */
export type RegistoRemoto = Pedida & {
  /** Único. É por ele que a app sabe se já o gravou. */
  id: string;
  /** Quando foi feito no computador, que pode ser muito antes de chegar à app. */
  data: number;
};

/** Sem erro, ficou gravado. */
export interface Resultado {
  id: string;
  erro: string | null;
}

export function descreverRemoto(r: Pedida): string {
  switch (r.tipo) {
    case 'gasto':
      return `Gastei ${formatarEuros(r.valor)}`;
    case 'recebimento':
      return `Recebi ${formatarEuros(r.valor)}`;
    case 'divida': {
      const valor = formatarEuros(r.valor + r.juros);
      return r.sentido === 'devem_me' ? `${r.pessoa} deve-me ${valor}` : `Devo ${valor} a ${r.pessoa}`;
    }
    case 'pagamento':
      return r.sentido === 'devem_me' ? `${r.pessoa} pagou-me ${formatarEuros(r.valor)}` : `Paguei ${formatarEuros(r.valor)} a ${r.pessoa}`;
    case 'extra':
      return `Mais ${formatarEuros(r.valor + r.juros)} na dívida de ${r.pessoa}`;
    case 'recontagem':
      return `Recontei ${formatarEuros(r.total)}`;
    case 'transferencia':
      return `Passei ${formatarEuros(r.valor)} de ${r.nomeDe} para ${r.nomePara}`;
    case 'conta':
      return `Criei a conta ${r.nome}${r.valor ? `, com ${formatarEuros(r.valor)}` : ''}`;
    case 'nome_conta':
      return `A conta ${r.antes} passou a chamar-se ${r.nome}`;
    case 'apagar_conta':
      return `Apaguei a conta ${r.nome}`;
    case 'alterar':
      return `Alterar "${r.titulo}"`;
    case 'apagar':
      return `Apagar "${r.titulo}"`;
  }
}
