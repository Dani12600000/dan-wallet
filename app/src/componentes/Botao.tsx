import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useCores } from '../tema';
import { Texto } from './Texto';

interface Props {
  texto: string;
  aoTocar: () => void;
  secundario?: boolean;
  desativado?: boolean;
  estilo?: StyleProp<ViewStyle>;
}

export function Botao({ texto, aoTocar, secundario, desativado, estilo }: Props) {
  const cores = useCores();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!desativado }}
      disabled={desativado}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.botao,
        { backgroundColor: secundario ? cores.botao : cores.principal, opacity: desativado ? 0.4 : pressed ? 0.75 : 1 },
        estilo,
      ]}
    >
      <Texto forte style={{ color: secundario ? cores.texto : cores.sobrePrincipal, textAlign: 'center' }}>
        {texto}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  botao: { minHeight: 60, borderRadius: 16, paddingHorizontal: 20, justifyContent: 'center' },
});
