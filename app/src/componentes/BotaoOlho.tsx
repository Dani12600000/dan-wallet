import { use } from 'react';
import { useBd } from '../bd/contexto';
import { Escondidos } from '../escondidos';
import { BotaoIcone } from './BotaoIcone';

/** Esconde ou mostra os valores em toda a app. O olho aparece riscado quando estão escondidos. */
export function BotaoOlho() {
  const { alternarValores } = useBd();
  const escondidos = use(Escondidos);
  return (
    <BotaoIcone
      icone={escondidos ? 'olhoRiscado' : 'olho'}
      nome={escondidos ? 'Mostrar os valores' : 'Esconder os valores'}
      aoTocar={alternarValores}
    />
  );
}
