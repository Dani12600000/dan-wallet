import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useCores } from '../tema';
import { Texto } from './Texto';

interface Props extends TextInputProps {
  nome: string;
  erro?: string | null;
  grande?: boolean;
}

export function Campo({ nome, erro, grande, ...resto }: Props) {
  const cores = useCores();
  return (
    <View style={{ gap: 6 }}>
      <Texto suave>{nome}</Texto>
      <TextInput
        accessibilityLabel={nome}
        placeholderTextColor={cores.textoSuave}
        style={[
          estilos.campo,
          grande && estilos.grande,
          { color: cores.texto, backgroundColor: cores.cartao, borderColor: erro ? cores.erro : cores.contorno },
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
  campo: { minHeight: 56, borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, fontSize: 18 },
  grande: { minHeight: 76, fontSize: 38, fontWeight: '700' },
});
