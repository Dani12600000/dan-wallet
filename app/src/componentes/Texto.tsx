import { Text, type TextProps } from 'react-native';
import { useCores } from '../tema';

const TAMANHOS = { enorme: 52, titulo: 22, normal: 17, pequeno: 14 } as const;

interface Props extends TextProps {
  tamanho?: keyof typeof TAMANHOS;
  forte?: boolean;
  suave?: boolean;
}

export function Texto({ tamanho = 'normal', forte, suave, style, ...resto }: Props) {
  const cores = useCores();
  return (
    <Text
      style={[
        {
          color: suave ? cores.textoSuave : cores.texto,
          fontSize: TAMANHOS[tamanho],
          fontWeight: forte ? '700' : '400',
          fontVariant: ['tabular-nums'],
        },
        style,
      ]}
      {...resto}
    />
  );
}
