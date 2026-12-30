import { use } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useBd } from '../bd/contexto';
import { Escondidos } from '../escondidos';
import { useCores } from '../tema';

/** Esconde ou mostra os valores em toda a app. O olho aparece riscado quando estão escondidos. */
export function BotaoOlho() {
  const cores = useCores();
  const { alternarValores } = useBd();
  const escondidos = use(Escondidos);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={escondidos ? 'Mostrar os valores' : 'Esconder os valores'}
      onPress={alternarValores}
      style={({ pressed }) => [estilos.botao, { backgroundColor: cores.botao, opacity: pressed ? 0.75 : 1 }]}
    >
      <View style={[estilos.olho, { borderColor: cores.texto }]} />
      <View style={[estilos.pupila, { backgroundColor: cores.texto }]} />
      {escondidos && <View style={[estilos.risco, { backgroundColor: cores.texto, borderColor: cores.botao }]} />}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  botao: { width: 56, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  // Um quadrado com dois cantos redondos, deitado e achatado, fica com a forma de um olho.
  olho: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderWidth: 2,
    borderTopLeftRadius: 16,
    borderBottomRightRadius: 16,
    transform: [{ scaleY: 0.75 }, { rotate: '45deg' }],
  },
  pupila: { position: 'absolute', width: 8, height: 8, borderRadius: 4 },
  risco: { position: 'absolute', width: 32, height: 5, borderTopWidth: 1.5, borderBottomWidth: 1.5, transform: [{ rotate: '-45deg' }] },
});
