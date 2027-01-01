import { join } from 'node:path';
import { nome } from '../../app/nome.json';
import { existeCofre } from './cofre';

/** O nome que a pasta das cópias tinha até à 0.10.1. Quem já lá as tem continua a usá-la. */
const ANTIGA = 'Carteira';

/**
 * Onde ficam as cópias: na primeira pasta de documentos, a não ser que já as haja noutro sítio.
 * CARTEIRA_PASTA serve para experimentar sem mexer nas cópias a sério.
 */
export function escolherPasta(documentos: readonly string[], ambiente = process.env): string {
  if (ambiente.CARTEIRA_PASTA) return ambiente.CARTEIRA_PASTA;
  const possiveis = [nome, ANTIGA].flatMap((n) => documentos.map((d) => join(d, n)));
  return possiveis.find(existeCofre) ?? possiveis[0]!;
}

/** Sempre a mesma porta: assim não se abrem dois programas a escrever nas mesmas cópias. */
export function portaDaPagina(ambiente = process.env): number {
  return ambiente.CARTEIRA_PASTA ? 0 : 41871;
}

export function explicarArranque(erro: unknown): string {
  if ((erro as NodeJS.ErrnoException).code === 'EADDRINUSE') return `O ${nome} já está aberto neste computador. Fecha-o primeiro.`;
  return erro instanceof Error ? erro.message : String(erro);
}
