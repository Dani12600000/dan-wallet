import { Pressable, StyleSheet, View } from 'react-native';
import { formatarEuros, type Conta } from 'nucleo';
import { RANHURAS, TINTA, useCores } from '../tema';
import { Texto } from './Texto';

/** Vermelho que se lê em cima dos cartões, que são sempre claros. */
const NEGATIVO = '#A3271D';
const TAPADO = 14;

/** As contas, como cartões metidos nas ranhuras da carteira. */
export function Ranhuras({ contas, aoTocar }: { contas: readonly Conta[]; aoTocar: (conta: Conta) => void }) {
  const cores = useCores();
  return (
    <View>
      {contas.map((c, i) => {
        const ultima = i === contas.length - 1;
        return (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            onPress={() => aoTocar(c)}
            style={({ pressed }) => [
              estilos.cartao,
              { backgroundColor: RANHURAS[i % RANHURAS.length], opacity: pressed ? 0.85 : 1 },
              i > 0 && { marginTop: -TAPADO },
              !ultima && { paddingBottom: 12 + TAPADO },
            ]}
          >
            <Texto numberOfLines={1} style={[estilos.letra, { flex: 1 }]}>
              {c.nome}
            </Texto>
            <Texto forte style={[estilos.letra, c.saldo < 0 && { color: NEGATIVO }]}>
              {formatarEuros(c.saldo)}
            </Texto>
          </Pressable>
        );
      })}
      <View style={[estilos.labio, { backgroundColor: cores.cartao }]} />
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
  },
  letra: { color: TINTA, fontSize: 18, fontWeight: '600' },
  labio: { height: 8, marginHorizontal: -6, borderRadius: 4 },
});
