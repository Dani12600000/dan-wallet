import { formatarEuros, type Centimos } from './dinheiro';
import type { Sentido } from './dividas';

interface Comum {
  /** Único. É por ele que a app sabe se já o gravou. */
  id: string;
  /** Quando foi feito no computador, que pode ser muito antes de chegar à app. */
  data: number;
  valor: Centimos;
  descricao: string;
}

/** Um registo feito no computador, à espera de ser gravado pela app. */
export type RegistoRemoto =
  | (Comum & { tipo: 'gasto' | 'recebimento'; conta: number })
  | (Comum & {
      tipo: 'divida';
      sentido: Sentido;
      pessoa: string;
      juros: Centimos;
      /** AAAA-MM-DD */
      dataLimite: string | null;
      /** Null se o dinheiro não passou pela carteira. */
      conta: number | null;
    });

/** Sem erro, ficou gravado. */
export interface Resultado {
  id: string;
  erro: string | null;
}

export function descreverRemoto(r: RegistoRemoto): string {
  if (r.tipo !== 'divida') return `${r.tipo === 'gasto' ? 'Gastei' : 'Recebi'} ${formatarEuros(r.valor)}`;
  const valor = formatarEuros(r.valor + r.juros);
  return r.sentido === 'devem_me' ? `${r.pessoa} deve-me ${valor}` : `Devo ${valor} a ${r.pessoa}`;
}
