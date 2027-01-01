import { use } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { QUANTIDADE_MAXIMA, formatarEuros, nomeDenominacao, type Denominacao } from 'nucleo';
import { Escondidos } from '../escondidos';
import { LETRA, useCores } from '../tema';
import { FormaDinheiro } from './FormaDinheiro';
import { Texto } from './Texto';

interface Props {
  denominacao: Denominacao;
  quantidade: number;
  /** Quantas há na carteira, quando são para entregar. */
  maximo?: number;
  aoMudar: (quantidade: number) => void;
}

/** Uma nota ou moeda, com − e + e a quantidade, que também se pode escrever. */
export function LinhaContagem({ denominacao, quantidade, maximo, aoMudar }: Props) {
  const cores = useCores();
  const escondidos = use(Escondidos);
  const nome = nomeDenominacao(denominacao);
  const limite = maximo ?? QUANTIDADE_MAXIMA;

  const passo = (sinal: '−' | '+', nova: number) => {
    const desativado = nova < 0 || nova > limite;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={sinal === '+' ? `Mais uma de ${nome}` : `Menos uma de ${nome}`}
        disabled={desativado}
        onPress={() => aoMudar(nova)}
        style={({ pressed }) => [
          estilos.passo,
          { backgroundColor: cores.cartao, opacity: desativado ? 0.35 : pressed ? 0.6 : 1 },
        ]}
      >
        <Texto forte maxFontSizeMultiplier={1.2} style={{ fontSize: 28, lineHeight: 34 }}>
          {sinal}
        </Texto>
      </Pressable>
    );
  };

  return (
    // Sem o collapsable, a linha mudar de sítio voltava a selecionar o número a meio de o escrever.
    <View collapsable={false} style={estilos.linha}>
      <FormaDinheiro denominacao={denominacao} />
      <View style={estilos.nome}>
        <Texto forte>{nome}</Texto>
        <Texto tamanho="pequeno" suave>
          {maximo === undefined ? formatarEuros(denominacao * quantidade) : `tens ${escondidos ? '•' : maximo}`}
        </Texto>
      </View>
      {passo('−', quantidade - 1)}
      <TextInput
        accessibilityLabel={`Quantidade de ${nome}`}
        value={String(quantidade)}
        onChangeText={(texto) => aoMudar(Math.min(limite, Number(texto.replace(/\D/g, '').replace(/^0+/, '').slice(0, 4))))}
        keyboardType="number-pad"
        selectTextOnFocus
        maxFontSizeMultiplier={1.2}
        style={[estilos.quantidade, { color: cores.texto, borderColor: cores.contorno, backgroundColor: 'transparent' }]}
      />
      {passo('+', quantidade + 1)}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nome: { flex: 1, paddingLeft: 4 },
  passo: { width: 52, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  quantidade: {
    width: 58,
    height: 56,
    borderWidth: 1,
    borderRadius: 14,
    textAlign: 'center',
    fontFamily: LETRA,
    fontSize: 20,
    fontWeight: '700',
    padding: 0,
  },
});
