import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useCores } from '../tema';
import { Texto } from './Texto';

interface Props {
  texto: string;
  aoTocar: () => void;
  secundario?: boolean;
  /** Para apagar: só contorno e texto, na cor de erro. */
  perigo?: boolean;
  desativado?: boolean;
  estilo?: StyleProp<ViewStyle>;
}

export function Botao({ texto, aoTocar, secundario, perigo, desativado, estilo }: Props) {
  const cores = useCores();
  const fundo = perigo ? 'transparent' : secundario || desativado ? cores.botao : cores.principal;
  const letra = perigo ? cores.erro : desativado ? cores.textoSuave : secundario ? cores.texto : cores.sobrePrincipal;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!desativado }}
      disabled={desativado}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.botao,
        { backgroundColor: fundo, opacity: desativado ? 0.7 : pressed ? 0.75 : 1 },
        perigo && { borderWidth: 1.5, borderColor: cores.erro },
        estilo,
      ]}
    >
      <Texto forte style={{ color: letra, textAlign: 'center' }}>
        {texto}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  botao: { minHeight: 60, borderRadius: 18, paddingHorizontal: 20, justifyContent: 'center' },
});
