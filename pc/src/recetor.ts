import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { TAMANHO_IV, contextoDaResposta, contextoDoPedido, type Destino, type Pedido } from 'nucleo';
import { cifrar, decifrar } from './cifra';

const PORTA = 41870;
const TAMANHO_MAXIMO = 20 * 1024 * 1024;

/** Recebe os dados decifrados e devolve a resposta. Um erro chega ao telemóvel com a sua mensagem. */
export type Tratar = (pedido: Pedido, dados: Buffer) => Promise<Uint8Array>;

/** A única parte que se abre à rede. Sem a chave do QR, não responde a nada. */
export class Recetor {
  private readonly chave = randomBytes(32);
  /** Os pedidos já vistos, para ninguém repetir um que tenha apanhado na rede. */
  private readonly vistos = new Set<string>();
  private servidor: Server | null = null;
  destino: Destino | null = null;

  constructor(private readonly tratar: Tratar) {}

  /** Ouve só nesse endereço, e não nas outras redes a que o computador está ligado. */
  async abrir(endereco: string): Promise<void> {
    if (this.destino?.endereco === endereco) return;
    this.fechar();
    const servidor = createServer((pedido, resposta) => {
      // Quem fecha a ligação é o telemóvel: se fosse o computador, o fim da resposta podia perder-se.
      this.responder(pedido).then(
        ({ estado, corpo = Buffer.alloc(0) }) => resposta.writeHead(estado, { 'Content-Length': corpo.length }).end(corpo),
        () => resposta.destroy(),
      );
    });
    servidor.requestTimeout = 60_000;
    await ouvir(servidor, endereco, PORTA).catch((e: NodeJS.ErrnoException) => {
      if (e.code !== 'EADDRINUSE') throw e;
      return ouvir(servidor, endereco, 0);
    });
    this.servidor = servidor;
    this.destino = { endereco, porta: (servidor.address() as AddressInfo).port, chave: this.chave.toString('hex') };
  }

  fechar(): void {
    this.servidor?.close();
    this.servidor?.closeAllConnections();
    this.servidor = null;
    this.destino = null;
  }

  private async responder(pedido: IncomingMessage): Promise<{ estado: number; corpo?: Buffer }> {
    const tipo = pedido.url === '/enviar' ? 'enviar' : pedido.url === '/repor' ? 'repor' : null;
    if (pedido.method !== 'POST' || !tipo) return { estado: 403 };
    const cifrado = await lerCorpo(pedido, TAMANHO_MAXIMO);
    if (!cifrado) return { estado: 413 };

    const iv = cifrado.subarray(0, TAMANHO_IV);
    let dados: Buffer;
    try {
      dados = decifrar(this.chave, cifrado, contextoDoPedido(tipo));
    } catch {
      return { estado: 403 };
    }
    const id = iv.toString('hex');
    if (this.vistos.has(id)) return { estado: 403 };
    this.vistos.add(id);

    const cifrada = (resposta: Uint8Array) => cifrar(this.chave, resposta, contextoDaResposta(tipo, iv));
    try {
      return { estado: 200, corpo: cifrada(await this.tratar(tipo, dados)) };
    } catch (e) {
      return { estado: 422, corpo: cifrada(Buffer.from(e instanceof Error ? e.message : String(e))) };
    }
  }
}

function ouvir(servidor: Server, endereco: string, porta: number): Promise<void> {
  return new Promise((certo, falhou) => {
    servidor.once('error', falhou);
    servidor.listen(porta, endereco, () => {
      servidor.off('error', falhou);
      certo();
    });
  });
}

/** Devolve null se passar do máximo. */
export async function lerCorpo(pedido: IncomingMessage, maximo: number): Promise<Buffer | null> {
  const partes: Buffer[] = [];
  let tamanho = 0;
  for await (const parte of pedido as AsyncIterable<Buffer>) {
    tamanho += parte.length;
    if (tamanho > maximo) return null;
    partes.push(parte);
  }
  return Buffer.concat(partes);
}
