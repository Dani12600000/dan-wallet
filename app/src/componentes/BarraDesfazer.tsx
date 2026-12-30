import { Pressable, StyleSheet, View } from 'react-native';
import { useBd } from '../bd/contexto';
import { useCores } from '../tema';
import { Texto } from './Texto';

/** Aparece durante uns segundos depois de gravar. */
export function BarraDesfazer() {
  const { gravada, desfazerGravada } = useBd();
  const cores = useCores();
  if (!gravada) return null;
  return (
    <View accessibilityLiveRegion="polite" style={[estilos.barra, { backgroundColor: cores.texto }]}>
      <Texto style={{ flex: 1, color: cores.fundo }}>{gravada.texto}</Texto>
      {gravada.acaoIds.length > 0 && (
        <Pressable accessibilityRole="button" onPress={desfazerGravada} style={estilos.botao}>
          <Texto forte style={{ color: cores.fundo, textDecorationLine: 'underline' }}>
            Desfazer
          </Texto>
        </Pressable>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    marginHorizontal: 12,
    marginBottom: 10,
    paddingLeft: 18,
    borderRadius: 14,
  },
  botao: { minHeight: 56, justifyContent: 'center', paddingHorizontal: 18 },
});
