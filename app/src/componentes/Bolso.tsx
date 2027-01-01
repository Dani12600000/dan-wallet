import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useCores } from '../tema';

const CANTO = 26;
/** Do bordo do bolso ao pesponto. */
const MARGEM = 9;

interface Props {
  /** O recorte ao centro, por onde se puxam as notas. */
  recorte?: boolean;
  /** Só os lados: a parte de baixo de um bolso que já começou mais acima. */
  continua?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** O bolso verde da carteira, cosido à volta. Não tem fundo cosido: sai pelo fim do ecrã. */
export function Bolso({ recorte, continua, style, children }: Props) {
  const cores = useCores();
  const [{ w, h }, setLado] = useState({ w: 0, h: 0 });
  // O desenho sai um ponto para fora, para o arredondamento não deixar uma risca.
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) => setLado({ w: layout.width, h: layout.height })}
      style={[continua && { backgroundColor: cores.fundo }, style]}
    >
      {w > 0 && (
        <Svg width={w + 1} height={h + 1} style={StyleSheet.absoluteFill} pointerEvents="none">
          {!continua && <Path d={`${contorno(w + 1, 0, recorte)}V${h + 1}H0Z`} fill={cores.fundo} />}
          <Path
            d={continua ? `M${MARGEM} 0V${h}M${w - MARGEM} 0V${h}` : `M${MARGEM} ${h}V${MARGEM + CANTO}${contorno(w, MARGEM, recorte).slice(1).replace(/^[^C]*/, '')}V${h}`}
            fill="none"
            stroke={cores.pesponto}
            strokeWidth={1.8}
            strokeDasharray="8 6"
            strokeLinecap="round"
          />
        </Svg>
      )}
      {children}
    </View>
  );
}

/** O bordo de cima, da esquerda para a direita, `m` pontos para dentro. */
function contorno(w: number, m: number, recorte?: boolean): string {
  const c = CANTO - m / 2;
  const meio = w / 2;
  const largo = 66 - m / 3;
  const fundura = 24;
  const corte = recorte
    ? `H${meio - largo}C${meio - largo * 0.72} ${m} ${meio - largo * 0.6} ${m + fundura} ${meio} ${m + fundura}S${meio + largo * 0.72} ${m} ${meio + largo} ${m}`
    : '';
  return `M${m} ${m + CANTO}C${m} ${m + CANTO - c * 0.55} ${m + c * 0.45} ${m} ${m + c} ${m}${corte}H${w - m - c}C${w - m - c * 0.45} ${m} ${w - m} ${m + CANTO - c * 0.55} ${w - m} ${m + CANTO}`;
}
