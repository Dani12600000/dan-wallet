import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useBd } from '../bd/contexto';
import { TINTA, useCores } from '../tema';
import { Texto } from './Texto';

const ALTURA = 140;
/** As margens de dentro do bolso que rola (`Ecra`): a aba tapa-o de ponta a ponta. */
const MARGENS = { marginTop: -26, marginHorizontal: -24 };

/** A aba por cima do bolso, com o fecho: os valores estão escondidos. Um toque abre-a. */
export function CarteiraFechada({ texto = 'Carteira fechada' }: { texto?: string }) {
  const cores = useCores();
  const { alternarValores } = useBd();
  const [w, setLargura] = useState(0);
  const meio = w / 2;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${texto}. Mostrar os valores`}
      onPress={alternarValores}
      onLayout={({ nativeEvent }) => setLargura(nativeEvent.layout.width)}
      style={({ pressed }) => [MARGENS, estilos.aba, { opacity: pressed ? 0.85 : 1 }]}
    >
      {w > 0 && (
        <Svg width={w + 1} height={ALTURA} style={StyleSheet.absoluteFill}>
          <Path
            d={`M0 26C0 10 12 0 26 0H${w - 25}C${w - 9} 0 ${w + 1} 10 ${w + 1} 26V86C${w + 1} 108 ${w - 18} 116 ${w - 44} 116H${meio + 57}C${meio + 37} 116 ${meio + 33} 140 ${meio} 140S${meio - 37} 116 ${meio - 57} 116H44C18 116 0 108 0 86z`}
            fill={cores.botao}
          />
          <Path
            d={`M9 84V33C9 20 18 9 32 9H${w - 32}C${w - 18} 9 ${w - 9} 20 ${w - 9} 33V84C${w - 9} 100 ${w - 24} 107 ${w - 44} 107H${meio + 55}C${meio + 31} 107 ${meio + 29} 131 ${meio} 131S${meio - 31} 107 ${meio - 55} 107H44C24 107 9 100 9 84z`}
            fill="none"
            stroke={cores.pesponto}
            strokeWidth={1.8}
            strokeDasharray="8 6"
            strokeLinecap="round"
          />
          <Circle cx={meio} cy={103} r={17} fill={cores.principal} />
          <Circle cx={meio} cy={103} r={12.5} fill="none" stroke={TINTA} strokeOpacity={0.45} strokeWidth={1.6} />
          {/* O "D" do logótipo, em traços para não depender da letra. */}
          <Path d="M191.5 97.5h3a5.5 5.5 0 0 1 0 11h-3z" transform={`translate(${meio - 195})`} fill="none" stroke={TINTA} strokeOpacity={0.75} strokeWidth={2.8} strokeLinejoin="round" />
        </Svg>
      )}
      <Texto maxFontSizeMultiplier={1.4} style={{ fontWeight: '600' }}>
        {texto}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({ aba: { height: ALTURA, alignItems: 'center', paddingTop: 34 } });
