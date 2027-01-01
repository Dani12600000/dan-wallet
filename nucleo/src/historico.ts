import { diferenca, somar, type Quantidades } from './carteira';
import { dadosDaCategoria, type Categoria } from './categorias';
import { formatarData } from './datas';
import { DENOMINACOES, formatarEuros, type Centimos, type Denominacao } from './dinheiro';
import { chaveDoNome, type Sentido } from './dividas';

export type TipoAcao = 'recontagem' | 'gasto' | 'recebimento' | 'divida_nova' | 'divida_extra' | 'divida_pagamento' | 'transferencia';

export interface ItemHistorico {
  id: number;
  tipo: TipoAcao;
  descricao: string | null;
  data: number;
  alteradaEm: number | null;
  /** Só num gasto, e pode não ter. */
  categoria: Categoria | null;
  /** O que a carteira ganhou ou perdeu, ou null se não mexeu nela. */
  carteira: Centimos | null;
  /** De que conta é o que mudou na carteira. Numa transferência, de onde sai. */
  conta: { id: number; nome: string };
  transferencia: { para: { id: number; nome: string }; valor: Centimos } | null;
  divida: {
    id: number;
    pessoaId: number;
    pessoa: string;
    sentido: Sentido;
    descricao: string | null;
    /** Sem os juros. Num pagamento a mais, inclui o excesso. */
    valor: Centimos;
    juros: Centimos;
  } | null;
}

export function tituloDoItem({ tipo, divida, conta, transferencia }: ItemHistorico): string {
  if (transferencia) return `Passei de ${conta.nome} para ${transferencia.para.nome}`;
  if (tipo === 'gasto') return 'Gastei';
  if (tipo === 'recebimento') return 'Recebi';
  if (tipo === 'recontagem' || !divida) return 'Recontagem';
  const { pessoa, sentido } = divida;
  const devemMe = sentido === 'devem_me';
  if (tipo === 'divida_nova') return devemMe ? `${pessoa} ficou a dever-me` : `Fiquei a dever a ${pessoa}`;
  if (tipo === 'divida_extra') return devemMe ? `${pessoa} ficou a dever-me mais` : `Fiquei a dever mais a ${pessoa}`;
  return devemMe ? `${pessoa} pagou-me` : `Paguei a ${pessoa}`;
}

/** Numa dívida é o valor dela, mesmo que a carteira não tenha mudado. */
export function valorDoItem(item: ItemHistorico): Centimos {
  return item.divida ? item.divida.valor + item.divida.juros : (item.transferencia?.valor ?? item.carteira ?? 0);
}

/** O nome da conta, ou null se o registo não mexeu na carteira. */
export function contaDoItem({ carteira, conta }: ItemHistorico): string | null {
  return carteira === null ? null : conta.nome;
}

/** "Comida", ou null se não for um gasto com categoria. */
export function categoriaDoItem({ categoria }: ItemHistorico): string | null {
  return categoria && dadosDaCategoria(categoria).nome;
}

export type FiltroTipo = 'tudo' | 'gasto' | 'recebimento' | 'divida' | 'recontagem' | 'transferencia';

export interface Filtro {
  texto: string;
  tipo: FiltroTipo;
  pessoaId: number | null;
  contaId?: number | null;
}

/** Procura sem ligar a maiúsculas nem acentos, também em valores ("3,40") e datas. */
export function filtrarHistorico(itens: readonly ItemHistorico[], { texto, tipo, pessoaId, contaId = null }: Filtro): ItemHistorico[] {
  const palavras = chaveDoNome(texto).split(' ').filter(Boolean);
  return itens.filter((item) => {
    if (tipo === 'divida' ? !item.divida : tipo !== 'tudo' && item.tipo !== tipo) return false;
    if (pessoaId !== null && item.divida?.pessoaId !== pessoaId) return false;
    if (contaId !== null && !(item.carteira !== null && item.conta.id === contaId) && !contasDaTransferencia(item).includes(contaId)) return false;
    if (palavras.length === 0) return true;
    const onde = chaveDoNome(
      [tituloDoItem(item), item.tipo === 'gasto' && dadosDaCategoria(item.categoria).nome, item.descricao, item.divida?.descricao, contaDoItem(item), formatarEuros(valorDoItem(item)), formatarData(item.data)].join(' '),
    );
    return palavras.every((p) => onde.includes(p));
  });
}

function contasDaTransferencia({ conta, transferencia }: ItemHistorico): number[] {
  return transferencia ? [conta.id, transferencia.para.id] : [];
}

export interface PassoCarteira {
  id: number;
  mudou: Quantidades;
  /** Só nas recontagens: o que foi contado. */
  contagem: Quantidades | null;
}

export interface CarteiraRefeita {
  /** O acerto de cada recontagem, que depende do que veio antes. */
  acertos: Map<number, Quantidades>;
  /** O primeiro passo em que uma quantidade ficava negativa. */
  negativo: { id: number; denominacao: Denominacao; quantidade: number } | null;
}

/** Percorre os passos por ordem. Uma recontagem fixa o que há; o acerto dela é que muda. */
export function refazerCarteira(passos: readonly PassoCarteira[]): CarteiraRefeita {
  const acertos = new Map<number, Quantidades>();
  let negativo: CarteiraRefeita['negativo'] = null;
  let atual: Quantidades = {};
  for (const { id, mudou, contagem } of passos) {
    if (contagem) {
      acertos.set(id, diferenca(atual, contagem));
      atual = contagem;
      continue;
    }
    atual = somar(atual, mudou);
    const denominacao = DENOMINACOES.find((d) => (atual[d] ?? 0) < 0);
    if (denominacao && !negativo) negativo = { id, denominacao, quantidade: atual[denominacao]! };
  }
  return { acertos, negativo };
}
