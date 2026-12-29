import type { Sentido } from 'nucleo';
import { useCores } from '../tema';
import { Texto } from './Texto';

/** Distinguem-se por texto e seta, além da cor: ↓ vai entrar, ↑ vai sair. */
export const SENTIDOS: Record<Sentido, { titulo: string; pessoa: string; seta: string }> = {
  devem_me: { titulo: 'Devem-me', pessoa: 'Deve-me', seta: '↓' },
  eu_devo: { titulo: 'Eu devo', pessoa: 'Eu devo', seta: '↑' },
};

export function useCorDoSentido(sentido: Sentido): string {
  const cores = useCores();
  return sentido === 'devem_me' ? cores.devemMe : cores.euDevo;
}

interface Props {
  sentido: Sentido;
  /** "Deve-me", para uma pessoa, em vez de "Devem-me". */
  pessoa?: boolean;
  forte?: boolean;
}

export function EtiquetaSentido({ sentido, pessoa, forte }: Props) {
  const { titulo, pessoa: singular, seta } = SENTIDOS[sentido];
  return (
    <Texto forte={forte} style={{ color: useCorDoSentido(sentido) }}>
      {seta} {pessoa ? singular : titulo}
    </Texto>
  );
}
