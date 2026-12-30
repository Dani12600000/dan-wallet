/** Todos os valores são cêntimos, em números inteiros. */
export type Centimos = number;

export const NOTAS = [50000, 20000, 10000, 5000, 2000, 1000, 500] as const;
export const MOEDAS = [200, 100, 50, 20, 10, 5, 2, 1] as const;
export const DENOMINACOES = [...NOTAS, ...MOEDAS] as const;

/** A nota de 500 € só aparece quando é ativada nas definições. */
export const NOTA_500 = 50000;

export type Denominacao = (typeof DENOMINACOES)[number];

export function eNota(denominacao: Denominacao): boolean {
  return denominacao >= 500;
}

/** 1250 → "12,50 €"; 123456 → "1 234,56 €". */
export function formatarEuros(valor: Centimos): string {
  if (!Number.isSafeInteger(valor)) throw new Error(`Valor inválido em cêntimos: ${valor}`);
  const absoluto = Math.abs(valor);
  const euros = String(Math.floor(absoluto / 100)).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  const centimos = String(absoluto % 100).padStart(2, '0');
  return `${valor < 0 ? '−' : ''}${euros},${centimos}\u00a0€`;
}

/** Igual a formatarEuros, mas mostra "+" nos valores positivos. */
export function formatarDiferenca(valor: Centimos): string {
  return `${valor > 0 ? '+' : ''}${formatarEuros(valor)}`;
}

/** 500 → "5 €"; 20 → "20 cênt.". */
export function nomeDenominacao(denominacao: Denominacao): string {
  return denominacao >= 100 ? `${denominacao / 100}\u00a0€` : `${denominacao}\u00a0cênt.`;
}

/**
 * Lê um valor escrito à mão, com vírgula ou ponto. Devolve null se não for um
 * valor válido. Não aceita separador de milhares: "1.234" seria ambíguo.
 */
export function lerEuros(texto: string): Centimos | null {
  const partes = /^(\d{0,9})(?:[.,](\d{0,2}))?$/.exec(texto.replace(/[\s€]/g, ''));
  if (!partes) return null;
  const [, euros = '', centimos = ''] = partes;
  if (euros === '' && centimos === '') return null;
  return Number(euros || '0') * 100 + Number(centimos.padEnd(2, '0'));
}

/** Tapa os valores num texto: "faltam 12,50 €" → "faltam ••••" */
export function esconder(texto: string): string {
  return texto.replace(/\d+(?:[\s.]\d{3})*,\d{2}\s?€/g, '••••');
}
