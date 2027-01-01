import { Pressable, StyleSheet, View } from 'react-native';
import type { Denominacao, Quantidades } from 'nucleo';
import { ASPETOS } from './FormaDinheiro';
import { Texto } from './Texto';

/** Quanto se vê de cada nota, por cima da que tem à frente. */
const TIRA = 39;
/** O canto levantado da primeira nota. */
const FOLGA = 6;
const INCLINACOES = ['-1.4deg', '0.9deg', '-0.6deg', '0.5deg'];

interface Props {
  notas: readonly Denominacao[];
  /** Sem elas, não diz quantas são: os valores estão escondidos. */
  quantidades?: Quantidades;
  aoTocar: () => void;
}

/** As notas a sair da carteira, a maior atrás. Ficam metidas no bolso, que é desenhado a seguir. */
export function NotasNoBolso({ notas, quantidades, aoTocar }: Props) {
  if (notas.length === 0) return <View style={{ height: 8 }} />;
  // Com muitas notas diferentes, aperta-se a fila para o total continuar à vista.
  const tira = notas.length > 4 ? Math.max(30, (TIRA * 4) / notas.length) : TIRA;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Ver as notas e moedas" onPress={aoTocar} style={{ height: FOLGA + tira * notas.length + 4 }}>
      {notas.map((d, i) => {
        const { fundo, texto } = ASPETOS[d];
        const n = quantidades?.[d] ?? 0;
        return (
          <View
            key={d}
            style={[
              estilos.nota,
              {
                top: FOLGA + i * tira,
                left: 20 + i * 8,
                right: 20 + i * 8,
                // A última ainda entra no recorte do bolso.
                height: (notas.length - i) * tira + 34,
                backgroundColor: fundo,
                transform: [{ rotate: INCLINACOES[i % INCLINACOES.length]! }],
              },
            ]}
          >
            <Texto forte maxFontSizeMultiplier={1.1} style={{ color: texto, fontSize: 19 }}>
              {d / 100} €
            </Texto>
            <Texto maxFontSizeMultiplier={1.1} style={{ color: texto, fontSize: 16, fontWeight: '600' }}>
              {quantidades ? `${n} ${n === 1 ? 'nota' : 'notas'}` : '••'}
            </Texto>
          </View>
        );
      })}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  nota: {
    position: 'absolute',
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingTop: 6,
  },
});
