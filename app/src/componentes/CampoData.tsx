import { Campo } from './Campo';

/** "3112" → "31/12", para se escrever a data só com o teclado numérico. */
function comBarras(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}

interface Props {
  nome: string;
  texto: string;
  aoMudar: (texto: string) => void;
  invalida: boolean;
}

export function CampoData({ nome, texto, aoMudar, invalida }: Props) {
  return (
    <Campo
      nome={nome}
      value={texto}
      onChangeText={(t) => aoMudar(comBarras(t))}
      keyboardType="number-pad"
      placeholder="dia/mês"
      erro={invalida ? 'Ex.: 31/12' : null}
    />
  );
}
