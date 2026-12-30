import type { Sentido } from 'nucleo';
import { useCores } from '../tema';
import { Texto } from './Texto';

/** Distinguem-se por texto e seta, além da cor: ↓ vai entrar, ↑ vai sair. */
export const SENTIDOS: Record<Sentido, { titulo: string; pessoa: string; paga: string; seta: string }> = {
  devem_me: { titulo: 'Devem-me', pessoa: 'Deve-me', paga: 'Devia-me', seta: '↓' },
  eu_devo: { titulo: 'Eu devo', pessoa: 'Eu devo', paga: 'Eu devia', seta: '↑' },
};

export function useCorDoSentido(sentido: Sentido): string {
  const cores = useCores();
  return sentido === 'devem_me' ? cores.devemMe : cores.euDevo;
}

interface Props {
  sentido: Sentido;
  /** "Deve-me", para uma pessoa, em vez de "Devem-me". */
  pessoa?: boolean;
  /** Já está paga: "Devia-me", sem cor nem seta. */
  paga?: boolean;
  forte?: boolean;
}

export function EtiquetaSentido({ sentido, pessoa, paga, forte }: Props) {
  const { titulo, pessoa: singular, paga: passado, seta } = SENTIDOS[sentido];
  const cor = useCorDoSentido(sentido);
  if (paga) return <Texto suave>{passado}</Texto>;
  return (
    <Texto forte={forte} style={{ color: cor }}>
      {seta} {pessoa ? singular : titulo}
    </Texto>
  );
}
