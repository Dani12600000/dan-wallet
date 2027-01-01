import { Pressable, StyleSheet } from 'react-native';
import { useCores } from '../tema';
import { Icone, type NomeIcone } from './Icone';

/** Um botão redondo, só com o desenho. O `nome` é o que o leitor de ecrã diz. */
export function BotaoIcone({ icone, nome, aoTocar }: { icone: NomeIcone; nome: string; aoTocar: () => void }) {
  const cores = useCores();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={nome}
      onPress={aoTocar}
      style={({ pressed }) => [estilos.botao, { backgroundColor: cores.botao, opacity: pressed ? 0.7 : 1 }]}
    >
      <Icone nome={icone} cor={cores.texto} />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  botao: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
