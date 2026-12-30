import { requireNativeView } from 'expo';
import type { Ref } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { Caixa } from 'nucleo';

export interface Fotografia {
  uri: string;
  caixas: Caixa[];
}

export interface Contador {
  /** A última imagem analisada, ou null se ainda não houver nenhuma. */
  tirar(): Promise<Fotografia | null>;
}

interface Props {
  ref?: Ref<Contador>;
  style?: StyleProp<ViewStyle>;
  lanterna?: boolean;
  /** Várias vezes por segundo. `tempo` é quanto demorou, em milissegundos. */
  onVer?: (evento: { nativeEvent: { caixas: Caixa[]; tempo: number } }) => void;
  onFalhar?: (evento: { nativeEvent: { erro: string } }) => void;
}

/** A câmara a reconhecer notas e moedas, sem internet. Pede a permissão antes de a mostrar. */
export const VistaContador = requireNativeView<Props>('Contador');
