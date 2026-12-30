/**
 * O que a app e o computador têm de combinar para falarem um com o outro.
 *
 * O computador mostra um QR com o endereço e uma chave que só vale enquanto o
 * programa estiver aberto. Cada pedido e cada resposta vão cifrados com ela, em
 * AES-256-GCM: 12 bytes aleatórios, o conteúdo e 16 bytes de verificação.
 */

/** 'enviar' leva a base de dados inteira; 'repor' pede uma ao computador. */
export type Pedido = 'enviar' | 'repor';

export const TAMANHO_IV = 12;

export interface Destino {
  endereco: string;
  porta: number;
  /** 32 bytes em hexadecimal. */
  chave: string;
}

export function escreverQr({ endereco, porta, chave }: Destino): string {
  return ['carteira1', endereco, porta, chave].join(':');
}

/** Devolve null se o QR não for deste programa. */
export function lerQr(texto: string): Destino | null {
  const partes = /^carteira1:(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5}):([0-9a-f]{64})$/.exec(texto);
  return partes && { endereco: partes[1]!, porta: Number(partes[2]), chave: partes[3]! };
}

/** Vai autenticado, sem ser enviado: um pedido não se pode fazer passar por outro. */
export function contextoDoPedido(pedido: Pedido): string {
  return `carteira1/${pedido}`;
}

/** Prende a resposta ao pedido, para não se aproveitar uma resposta antiga. */
export function contextoDaResposta(pedido: Pedido, iv: Uint8Array): string {
  return `carteira1/${pedido}/resposta/${[...iv].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}
