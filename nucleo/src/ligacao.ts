/**
 * O que a app e o computador têm de combinar para falarem um com o outro.
 *
 * O computador mostra um QR com o endereço e uma chave que só serve para
 * emparelhar. A resposta traz a chave definitiva, que os dois guardam. Cada
 * pedido e cada resposta vão cifrados, em AES-256-GCM: 12 bytes aleatórios, o
 * conteúdo e 16 bytes de verificação.
 *
 * O programa do computador tem um número de sessão, que muda sempre que abre e
 * entra em cada pedido: assim um pedido apanhado na rede não serve mais tarde.
 * Quem usar a sessão errada recebe um 403 com a certa, e repete o pedido.
 *
 * Se o endereço deixar de servir, o telemóvel procura o computador na rede: manda
 * a todos uma pergunta vazia, cifrada com a chave, e só o computador que a tem
 * responde. Se a rede falhar, os mesmos pedidos e respostas vão por Bluetooth.
 */

/**
 * - `emparelhar`: traz a chave definitiva. É o único que usa a chave do QR.
 * - `sincronizar`: leva resultados e traz registos feitos no computador.
 * - `enviar`: leva a base de dados inteira, a pedido do dono.
 * - `atualizar`: o mesmo, mas sozinho, depois de cada mudança.
 * - `repor`: traz uma cópia do computador.
 * - `exemplo`: leva uma fotografia corrigida, para treinar a câmara.
 */
export const PEDIDOS = ['emparelhar', 'sincronizar', 'enviar', 'atualizar', 'repor', 'exemplo'] as const;
export type Pedido = (typeof PEDIDOS)[number];

export const TAMANHO_IV = 12;

/** Onde o computador ouve as perguntas de quem o procura, por UDP. */
export const PORTA_PROCURA = 41871;

/** O endereço de um computador sem rede: só se chega lá por Bluetooth. */
export const SEM_REDE = '0.0.0.0';

/** Vai autenticado com a pergunta de quem procura. */
export const CONTEXTO_PROCURA = 'carteira2/procurar';

/** Prende a resposta à pergunta. O conteúdo é a porta, em texto. */
export function contextoDoAchado(iv: Uint8Array): string {
  return `${CONTEXTO_PROCURA}/resposta/${emHexadecimal(iv)}`;
}

/**
 * Por Bluetooth, o telemóvel anuncia-se e é o computador que se liga a ele. Cada
 * mensagem vai aos bocados: 4 bytes com o tamanho do que vem a seguir, e o resto.
 * - Pedido: 2 bytes com o maior bocado que o telemóvel aceita, 1 com o tamanho do nome, o nome e o conteúdo.
 * - Resposta: 2 bytes com o estado e o conteúdo.
 * Os números vão com o byte maior primeiro. Os mesmos identificadores estão em Bluetooth.kt.
 */
export const BLUETOOTH = {
  servico: '6b1f0001-5d0c-4e0b-9d5a-64616e77616c',
  pedido: '6b1f0002-5d0c-4e0b-9d5a-64616e77616c',
  resposta: '6b1f0003-5d0c-4e0b-9d5a-64616e77616c',
} as const;

export interface Destino {
  endereco: string;
  porta: number;
  /** 32 bytes em hexadecimal. */
  chave: string;
}

export function escreverQr({ endereco, porta, chave }: Destino): string {
  return ['carteira2', endereco, porta, chave].join(':');
}

/** Devolve null se o QR não for deste programa. */
export function lerQr(texto: string): Destino | null {
  const partes = /^carteira2:(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5}):([0-9a-f]{64})$/.exec(texto);
  return partes && { endereco: partes[1]!, porta: Number(partes[2]), chave: partes[3]! };
}

/** Vai autenticado, sem ser enviado: um pedido não se pode fazer passar por outro. */
export function contextoDoPedido(pedido: Pedido, sessao: string): string {
  return `carteira2/${pedido}/${sessao}`;
}

/** Prende a resposta ao pedido, para não se aproveitar uma resposta antiga. */
export function contextoDaResposta(pedido: Pedido, iv: Uint8Array): string {
  return `carteira2/${pedido}/resposta/${emHexadecimal(iv)}`;
}

export function emHexadecimal(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}
