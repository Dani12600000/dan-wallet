import { DENOMINACOES, eNota, type Centimos, type Denominacao } from './dinheiro';

/** Quantas notas ou moedas há de cada denominação. O que falta vale zero. */
export type Quantidades = Partial<Record<Denominacao, number>>;

export interface Resumo {
  total: Centimos;
  notas: { quantidade: number; valor: Centimos };
  moedas: { quantidade: number; valor: Centimos };
}

export const QUANTIDADE_MAXIMA = 9999;

export function total(quantidades: Quantidades): Centimos {
  return DENOMINACOES.reduce((soma, d) => soma + d * (quantidades[d] ?? 0), 0);
}

export function resumir(quantidades: Quantidades): Resumo {
  const resumo: Resumo = {
    total: total(quantidades),
    notas: { quantidade: 0, valor: 0 },
    moedas: { quantidade: 0, valor: 0 },
  };
  for (const d of DENOMINACOES) {
    const grupo = eNota(d) ? resumo.notas : resumo.moedas;
    const quantidade = quantidades[d] ?? 0;
    grupo.quantidade += quantidade;
    grupo.valor += quantidade * d;
  }
  return resumo;
}

/** O que mudou de `antes` para `depois`. Só inclui as denominações que mudaram. */
export function diferenca(antes: Quantidades, depois: Quantidades): Quantidades {
  const resultado: Quantidades = {};
  for (const d of DENOMINACOES) {
    const mudou = (depois[d] ?? 0) - (antes[d] ?? 0);
    if (mudou !== 0) resultado[d] = mudou;
  }
  return resultado;
}

export function somar(a: Quantidades, b: Quantidades): Quantidades {
  const resultado: Quantidades = {};
  for (const d of DENOMINACOES) {
    const soma = (a[d] ?? 0) + (b[d] ?? 0);
    if (soma !== 0) resultado[d] = soma;
  }
  return resultado;
}

/** Quantidades que se podem ter na carteira: inteiras e nunca negativas. */
export function saoValidas(quantidades: Quantidades): boolean {
  return DENOMINACOES.every((d) => {
    const q = quantidades[d] ?? 0;
    return Number.isInteger(q) && q >= 0 && q <= QUANTIDADE_MAXIMA;
  });
}
