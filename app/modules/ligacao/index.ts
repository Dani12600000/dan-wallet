import { requireNativeModule } from 'expo';

interface Ligacao {
  /** Pergunta a toda a rede e devolve a primeira resposta. */
  procurar(pergunta: Uint8Array, porta: number, tempo: number): Promise<{ endereco: string; dados: Uint8Array } | null>;
  estadoBluetooth(): 'pronto' | 'desligado' | 'sem-permissao' | 'nao-ha';
  /** `espera` é até o computador se ligar; `tempo`, até ele responder. */
  pedirBluetooth(nome: string, corpo: Uint8Array, espera: number, tempo: number): Promise<{ estado: number; corpo: Uint8Array }>;
  recusarBluetooth(): Promise<void>;
  /** Deixa de se anunciar. O pedido seguinte volta a abri-lo. */
  fecharBluetooth(): Promise<void>;
}

/** Procurar o computador na rede e falar com ele por Bluetooth (android/src/main/java/pt/dan/ligacao). */
export default requireNativeModule<Ligacao>('Ligacao');
