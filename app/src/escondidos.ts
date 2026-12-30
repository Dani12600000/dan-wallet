import { createContext } from 'react';

/** Se os valores estão tapados. O `Texto` trata disso sozinho em todos os ecrãs. */
export const Escondidos = createContext(false);

/** "faltam 12,50 €" → "faltam ••••" */
export function esconder(texto: string): string {
  return texto.replace(/\d+(?:[\s.]\d{3})*,\d{2}\s?€/g, '••••');
}
