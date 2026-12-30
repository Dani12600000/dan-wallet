import { useRouter } from 'expo-router';
import { use, type ReactNode } from 'react';
import { useBd } from '../bd/contexto';
import { Escondidos } from '../escondidos';
import { Aviso } from './Aviso';

/** Para ecrãs que não fazem sentido com os valores tapados, como alterar um registo. */
export function SoComValores({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { alternarValores } = useBd();
  if (!use(Escondidos)) return children;
  return (
    <Aviso
      titulo="Os valores estão escondidos"
      texto="Para abrir isto tens de os voltar a mostrar."
      acao="Mostrar os valores"
      aoTocar={alternarValores}
      aoVoltar={() => router.back()}
    />
  );
}
