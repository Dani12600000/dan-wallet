import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { useCores } from '../tema';
import { Icone } from './Icone';
import { Texto } from './Texto';

/** Uma escolha entre várias, com um toque. */
export function Etiqueta({ nome, desenho, escolhida, aoTocar }: { nome: string; desenho?: string; escolhida: boolean; aoTocar: () => void }) {
  const cores = useCores();
  const cor = escolhida ? cores.sobrePrincipal : cores.texto;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: escolhida }}
      onPress={aoTocar}
      style={[estilos.etiqueta, { backgroundColor: escolhida ? cores.principal : cores.botao }]}
    >
      {desenho && <Icone desenho={desenho} cor={cor} tamanho={20} />}
      <Texto forte={escolhida} style={{ color: cor }}>
        {nome}
      </Texto>
    </Pressable>
  );
}

/** Etiquetas numa linha que rola para o lado, de uma ponta à outra do ecrã. */
export function FilaEtiquetas({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ flexGrow: 0, flexShrink: 0 }}
      contentContainerStyle={estilos.fila}
    >
      {children}
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  fila: { gap: 8, paddingHorizontal: 24, paddingBottom: 8 },
  etiqueta: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 18, borderRadius: 24 },
});
