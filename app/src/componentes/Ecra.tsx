import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCores } from '../tema';
import { BarraDesfazer } from './BarraDesfazer';
import { Texto } from './Texto';

interface Props {
  titulo: string;
  /** Aparece à direita do título. */
  canto?: ReactNode;
  /** Fica sempre visível em baixo, ao alcance do polegar. */
  rodape?: ReactNode;
  /** Desliga-se quando o conteúdo já é uma lista que rola. */
  rolar?: boolean;
  children: ReactNode;
}

export function Ecra({ titulo, canto, rodape, rolar = true, children }: Props) {
  const cores = useCores();
  const margens = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: cores.fundo }}>
      <View style={[estilos.topo, { paddingTop: margens.top + 12 }]}>
        <Texto tamanho="titulo" forte accessibilityRole="header" style={{ flexShrink: 1 }}>
          {titulo}
        </Texto>
        {canto}
      </View>
      {rolar ? (
        <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{children}</View>
      )}
      <BarraDesfazer />
      {rodape && (
        <View
          style={[
            estilos.rodape,
            { backgroundColor: cores.cartao, borderColor: cores.contorno, paddingBottom: margens.bottom + 12 },
          ]}
        >
          {rodape}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 8,
    minHeight: 60,
  },
  conteudo: { padding: 20, paddingTop: 8, gap: 12 },
  rodape: { borderTopWidth: 1, paddingHorizontal: 20, paddingTop: 12, gap: 12 },
});
