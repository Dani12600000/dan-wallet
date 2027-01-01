import type { Centimos } from '../dinheiro';
import { calcularGraficos, type Graficos, type Periodo } from '../graficos';
import type { Bd } from './bd';
import { lerDividas } from './dividas';
import { lerHistorico } from './historico';

export interface QuemDeve {
  total: Centimos;
  /** Da que tem mais para a que tem menos. */
  pessoas: { nome: string; valor: Centimos }[];
}

export async function lerGraficos(bd: Bd, periodo: Periodo, agora: number): Promise<Graficos & { /** Agora, seja qual for o período. */ devemMe: QuemDeve }> {
  const [itens, dividas] = await Promise.all([lerHistorico(bd), lerDividas(bd)]);
  const valores = new Map<string, Centimos>();
  for (const d of dividas) if (d.sentido === 'devem_me' && d.falta > 0) valores.set(d.pessoa, (valores.get(d.pessoa) ?? 0) + d.falta);
  const pessoas = [...valores].map(([nome, valor]) => ({ nome, valor })).sort((a, b) => b.valor - a.valor);
  const total = pessoas.reduce((t, p) => t + p.valor, 0);
  return { ...calcularGraficos(itens, periodo, agora), devemMe: { total, pessoas } };
}
