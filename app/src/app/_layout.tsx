import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { FornecedorBd } from '../bd/contexto';
import { Bloqueio } from '../componentes/Bloqueio';
import { useCores } from '../tema';

export default function Raiz() {
  const cores = useCores();
  return (
    <FornecedorBd>
      <StatusBar style="auto" />
      <Bloqueio>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cores.fundo } }} />
      </Bloqueio>
    </FornecedorBd>
  );
}
