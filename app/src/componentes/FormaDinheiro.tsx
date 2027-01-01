import { StyleSheet, View } from 'react-native';
import { eNota, type Denominacao } from 'nucleo';
import { Texto } from './Texto';

interface Aspeto {
  fundo: string;
  aro: string;
  texto: string;
}

const COBRE: Aspeto = { fundo: '#B8703F', aro: '#8F5229', texto: '#FFFFFF' };
const OURO: Aspeto = { fundo: '#DDB64A', aro: '#B08A25', texto: '#2B2208' };

/** Cores habituais do euro, sem imitar as notas e moedas reais. */
export const ASPETOS: Record<Denominacao, Aspeto> = {
  50000: { fundo: '#75498F', aro: '#AE86C6', texto: '#FFFFFF' },
  20000: { fundo: '#E3C23C', aro: '#F3DD83', texto: '#2B2208' },
  10000: { fundo: '#3B7F49', aro: '#85BD90', texto: '#FFFFFF' },
  5000: { fundo: '#E3802B', aro: '#F0A765', texto: '#17201C' },
  2000: { fundo: '#2D68AD', aro: '#6A9BD3', texto: '#FFFFFF' },
  1000: { fundo: '#BF3F36', aro: '#DB776F', texto: '#FFFFFF' },
  500: { fundo: '#5F6769', aro: '#959DA0', texto: '#FFFFFF' },
  200: { fundo: '#DDB64A', aro: '#A9AFB2', texto: '#2B2208' },
  100: { fundo: '#D3D7D9', aro: '#C79F35', texto: '#22282A' },
  50: OURO,
  20: OURO,
  10: OURO,
  5: COBRE,
  2: COBRE,
  1: COBRE,
};

export function FormaDinheiro({ denominacao }: { denominacao: Denominacao }) {
  const { fundo, aro, texto } = ASPETOS[denominacao];
  const nota = eNota(denominacao);
  return (
    <View style={estilos.espaco} importantForAccessibility="no-hide-descendants">
      <View style={[nota ? estilos.nota : estilos.moeda, { backgroundColor: fundo, borderColor: aro }]}>
        <Texto forte maxFontSizeMultiplier={1} style={{ color: texto, fontSize: nota ? 18 : 16 }}>
          {denominacao >= 100 ? denominacao / 100 : denominacao}
        </Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  espaco: { width: 72, alignItems: 'center' },
  nota: { width: 72, height: 42, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  moeda: { width: 44, height: 44, borderRadius: 22, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
});
