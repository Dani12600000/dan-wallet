import { formatarEuros, type Centimos } from './dinheiro';

/** Como se calculam os juros de uma dívida. Cada pessoa escolhe a sua regra, ou nenhuma. */
export interface RegraJuros {
  /** O menos que se paga de juros, seja qual for o valor. */
  minimo: Centimos;
  /** Em centésimos de 1%: 1000 são 10%. */
  taxa: number;
}

export const TAXA_MAXIMA = 10_000;

export function calcularJuros(valor: Centimos, regra: RegraJuros | null): Centimos {
  return regra ? Math.max(regra.minimo, Math.round((valor * regra.taxa) / 10_000)) : 0;
}

/** Se o valor não mudou, ou se já não há regra, os juros ficam como foram combinados na altura. */
export function jurosAoAlterar(
  valor: Centimos,
  antes: { valor: Centimos; juros: Centimos } | null,
  regra: RegraJuros | null,
): Centimos {
  return antes?.juros && (valor === antes.valor || !regra) ? antes.juros : calcularJuros(valor, regra);
}

/** "10%, no mínimo 10,00 €" */
export function descreverRegra({ minimo, taxa }: RegraJuros): string {
  const percentagem = `${String(taxa / 100).replace('.', ',')}%`;
  if (!minimo) return percentagem;
  return taxa ? `${percentagem}, no mínimo ${formatarEuros(minimo)}` : `${formatarEuros(minimo)} fixos`;
}
