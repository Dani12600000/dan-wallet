import Svg, { Circle, Path, Rect } from 'react-native-svg';

const DESENHOS = {
  olho: (
    <>
      <Path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" />
      <Circle cx={12} cy={12} r={3} />
    </>
  ),
  olhoRiscado: (
    <>
      <Path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" />
      <Path d="M4 20L20 4" />
    </>
  ),
  definicoes: (
    <>
      <Path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
      <Circle cx={16} cy={7} r={2.6} />
      <Circle cx={8} cy={17} r={2.6} />
    </>
  ),
  historico: <Path d="M4 6h16M4 12h16M4 18h10" />,
  contas: (
    <>
      <Rect x={3} y={5} width={18} height={14} rx={3} />
      <Path d="M3 10.5h18" />
    </>
  ),
  graficos: <Path d="M5 20v-7M12 20V5M19 20v-11" />,
  antes: <Path d="M15 5l-7 7 7 7" />,
  depois: <Path d="M9 5l7 7-7 7" />,
  camara: (
    <>
      <Path d="M3 8h4l2-3h6l2 3h4v11H3z" />
      <Circle cx={12} cy={13} r={3.5} />
    </>
  ),
} as const;

export type NomeIcone = keyof typeof DESENHOS;

/** Só enfeita: quem o usa diz por texto o que faz. `desenho` é o de uma categoria. */
export function Icone({ nome, desenho, cor, tamanho = 24 }: { nome?: NomeIcone; desenho?: string; cor: string; tamanho?: number }) {
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round">
      {nome ? DESENHOS[nome] : <Path d={desenho} />}
    </Svg>
  );
}
