import { lerEuros } from 'nucleo';
import { Campo } from './Campo';

/** O valor escrito, em cêntimos, ou null enquanto não for um valor acima de zero. */
export function valorDe(texto: string): number | null {
  return lerEuros(texto) || null;
}

interface Props {
  texto: string;
  aoMudar: (texto: string) => void;
  /** Não abre logo o teclado, para se ver primeiro o que está gravado. */
  semFoco?: boolean;
}

/** Abre logo com o teclado numérico. Aceita vírgula ou ponto. */
export function CampoValor({ texto, aoMudar, semFoco }: Props) {
  const invalido = texto.trim() !== '' && lerEuros(texto) === null;
  return (
    <Campo
      nome="Valor em euros"
      value={texto}
      onChangeText={aoMudar}
      keyboardType="decimal-pad"
      placeholder="0,00"
      autoFocus={!semFoco}
      grande
      erro={invalido ? 'Escreve um valor como 12,50' : null}
    />
  );
}
