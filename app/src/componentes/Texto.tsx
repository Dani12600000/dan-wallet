import { Children, use } from 'react';
import { Text, type TextProps } from 'react-native';
import { esconder } from 'nucleo';
import { Escondidos } from '../escondidos';
import { LETRA, useCores } from '../tema';

const TAMANHOS = { enorme: 60, titulo: 22, normal: 17, pequeno: 15 } as const;

interface Props extends TextProps {
  tamanho?: keyof typeof TAMANHOS;
  forte?: boolean;
  suave?: boolean;
}

/** Tapa sozinho os valores em euros quando estão escondidos, para nenhum ecrã se esquecer. */
export function Texto({ tamanho = 'normal', forte, suave, style, children, ...resto }: Props) {
  const cores = useCores();
  const escondidos = use(Escondidos);
  return (
    <Text
      style={[
        {
          color: suave ? cores.textoSuave : cores.texto,
          fontFamily: LETRA,
          fontSize: TAMANHOS[tamanho],
          fontWeight: forte ? (tamanho === 'enorme' ? '800' : '700') : '400',
          fontVariant: ['tabular-nums'],
        },
        style,
      ]}
      {...resto}
    >
      {escondidos ? Children.map(children, (c) => (typeof c === 'string' ? esconder(c) : c)) : children}
    </Text>
  );
}
