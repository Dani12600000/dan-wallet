import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NoTopo, useCores } from '../tema';
import { BarraDesfazer } from './BarraDesfazer';
import { Bolso } from './Bolso';
import { Texto } from './Texto';

interface Props {
  titulo: string;
  /** Aparece à direita do título. */
  canto?: ReactNode;
  /** Fica entre o título e o bolso, sobre o amarelo, e rola com o resto. */
  alto?: ReactNode;
  /** O recorte do bolso, por onde saem as notas do `alto`. */
  recorte?: boolean;
  /** Fica sempre visível em baixo, ao alcance do polegar. */
  rodape?: ReactNode;
  /** Desliga-se quando o conteúdo já é uma lista que rola. */
  rolar?: boolean;
  children: ReactNode;
}

export function Ecra({ titulo, canto, alto, recorte, rodape, rolar = true, children }: Props) {
  const cores = useCores();
  const margens = useSafeAreaInsets();
  const fim = { paddingBottom: margens.bottom + 14 };
  const baixo = (
    <>
      <BarraDesfazer />
      {rodape && <View style={[estilos.rodape, fim]}>{rodape}</View>}
    </>
  );
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: cores.topo }}>
      <NoTopo value>
        <View style={[estilos.topo, { paddingTop: margens.top + 10 }]}>
          <Texto forte accessibilityRole="header" style={estilos.titulo}>
            {titulo}
          </Texto>
          {canto}
        </View>
      </NoTopo>
      {alto ? (
        <>
          <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
            <NoTopo value>{alto}</NoTopo>
            <Bolso recorte={recorte} style={estilos.bolsoQueRola}>
              {children}
            </Bolso>
          </ScrollView>
          <Bolso continua style={estilos.fim}>{baixo}</Bolso>
        </>
      ) : (
        <Bolso style={estilos.bolso}>
          {rolar ? (
            <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          ) : (
            <View style={{ flex: 1 }}>{children}</View>
          )}
          {baixo}
        </Bolso>
      )}
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 12,
    minHeight: 60,
  },
  titulo: { flexShrink: 1, fontSize: 24, fontWeight: '800' },
  // O espaço de cima deixa o pesponto à vista quando o conteúdo rola.
  bolso: { flex: 1, paddingTop: 18 },
  bolsoQueRola: { flexGrow: 1, paddingTop: 26, paddingHorizontal: 24, paddingBottom: 12, gap: 12 },
  // Sobrepõe-se um ponto, para o amarelo não espreitar entre os dois.
  fim: { marginTop: -1 },
  conteudo: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 20, gap: 12 },
  rodape: { paddingHorizontal: 24, paddingTop: 12, gap: 12 },
});
