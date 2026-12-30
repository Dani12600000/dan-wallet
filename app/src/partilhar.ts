import { shareAsync } from 'expo-sharing';

/** Abre o menu de partilha do Android com um ficheiro. */
export async function partilhar(uri: string, mimeType: string, titulo: string): Promise<void> {
  try {
    await shareAsync(uri, { mimeType, dialogTitle: titulo });
  } catch (e) {
    // Se o Android fechar o menu à força, a biblioteca fica à espera dele até a app reiniciar.
    if (String(e).includes('Another share request')) {
      throw new Error('O menu de partilha do Android ficou preso. Fecha a app por completo, volta a abri-la e tenta outra vez.');
    }
    throw e;
  }
}
