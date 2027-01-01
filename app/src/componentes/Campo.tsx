import { use } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { LETRA, NoTopo, useCores } from '../tema';
import { Texto } from './Texto';

interface Props extends TextInputProps {
  nome: string;
  erro?: string | null;
  grande?: boolean;
}

export function Campo({ nome, erro, grande, ...resto }: Props) {
  const cores = useCores();
  const noTopo = use(NoTopo);
  return (
    <View style={{ gap: 6 }}>
      <Texto suave>{nome}</Texto>
      <TextInput
        accessibilityLabel={nome}
        placeholderTextColor={cores.textoSuave}
        cursorColor={cores.principal}
        style={[
          estilos.campo,
          { color: cores.texto, backgroundColor: cores.cartao, borderColor: erro ? cores.erro : cores.contorno },
          grande && estilos.grande,
          // No topo, o valor lê-se como o total da carteira, sem caixa à volta.
          grande && noTopo && estilos.solto,
        ]}
        {...resto}
      />
      {erro && (
        <Texto tamanho="pequeno" style={{ color: cores.erro }}>
          {erro}
        </Texto>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: { minHeight: 56, borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, fontSize: 18, fontFamily: LETRA },
  grande: { minHeight: 76, fontSize: 38, fontWeight: '800' },
  solto: { backgroundColor: 'transparent', borderWidth: 0, paddingHorizontal: 0, paddingVertical: 0, fontSize: 60 },
});
