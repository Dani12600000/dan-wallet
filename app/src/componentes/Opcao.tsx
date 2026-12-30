import { Pressable, StyleSheet, View } from 'react-native';
import { useCores } from '../tema';
import { Texto } from './Texto';

interface Props {
  texto: string;
  ligada: boolean;
  aoMudar: (ligada: boolean) => void;
}

/** Uma opção que se liga e desliga com um toque. O visto distingue-a sem depender da cor. */
export function Opcao({ texto, ligada, aoMudar }: Props) {
  const cores = useCores();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={texto}
      accessibilityState={{ checked: ligada }}
      onPress={() => aoMudar(!ligada)}
      style={estilos.opcao}
    >
      <View
        style={[
          estilos.caixa,
          { borderColor: ligada ? cores.principal : cores.textoSuave, backgroundColor: ligada ? cores.principal : 'transparent' },
        ]}
      >
        {ligada && (
          <Texto forte maxFontSizeMultiplier={1} style={{ color: cores.sobrePrincipal, lineHeight: 20 }}>
            ✓
          </Texto>
        )}
      </View>
      <Texto forte={ligada} style={{ flexShrink: 1 }}>
        {texto}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  opcao: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, flexShrink: 1 },
  caixa: { width: 26, height: 26, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
