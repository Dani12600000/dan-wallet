import type { Centimos } from './dinheiro';

/** Até 100 € são 10 € fixos; acima disso, 10%. Aos 100 € as duas contas dão o mesmo. */
export const JUROS_FIXOS: Centimos = 1000;
export const JUROS_POR_CENTO = 10;

export function calcularJuros(valor: Centimos): Centimos {
  return Math.max(JUROS_FIXOS, Math.round((valor * JUROS_POR_CENTO) / 100));
}
