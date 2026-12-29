import type { Centimos } from './dinheiro';

export type Sentido = 'devem_me' | 'eu_devo';
export type TipoRegisto = 'inicial' | 'extra' | 'pagamento';

export interface Registo {
  tipo: TipoRegisto;
  valor: Centimos;
}

export function sentidoContrario(sentido: Sentido): Sentido {
  return sentido === 'devem_me' ? 'eu_devo' : 'devem_me';
}

/** O que falta pagar: valor inicial, mais os extras, menos os pagamentos. */
export function falta(registos: readonly Registo[]): Centimos {
  return registos.reduce((soma, r) => soma + (r.tipo === 'pagamento' ? -r.valor : r.valor), 0);
}

/** Divide um pagamento entre o que abate à dívida e o que sobra. */
export function dividirPagamento(emFalta: Centimos, valor: Centimos): { abate: Centimos; excesso: Centimos } {
  const abate = Math.min(emFalta, valor);
  return { abate, excesso: valor - abate };
}

/** Positivo: a pessoa deve-me. Negativo: devo eu. */
export function saldo(dividas: readonly { sentido: Sentido; falta: Centimos }[]): Centimos {
  return dividas.reduce((soma, d) => soma + (d.sentido === 'devem_me' ? d.falta : -d.falta), 0);
}

export function limparNome(nome: string): string {
  return nome.trim().replace(/\s+/g, ' ');
}

/** "  JOÃO  Silva" e "joao silva" são a mesma pessoa. */
export function chaveDoNome(nome: string): string {
  return limparNome(nome)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}
