import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { FornecedorBd } from '../bd/contexto';
import { useCores } from '../tema';

export default function Raiz() {
  const cores = useCores();
  return (
    <FornecedorBd>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cores.fundo } }} />
    </FornecedorBd>
  );
}
