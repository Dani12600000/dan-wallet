import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PEDIDOS, TAMANHO_IV, contextoDaResposta, contextoDoPedido, type Destino, type Pedido } from 'nucleo';
import { cifrar, decifrar } from './cifra';

const PORTA = 41870;
const TAMANHO_MAXIMO = 20 * 1024 * 1024;

export interface Dono {
  /** As chaves aceites para um pedido. O QR só serve para emparelhar. */
  chaves(pedido: Pedido): Buffer[];
  /** Recebe os dados decifrados e devolve a resposta. Um erro chega ao telemóvel com a sua mensagem. */
  tratar(pedido: Pedido, dados: Buffer, chave: Buffer): Promise<Uint8Array>;
}

/** A única parte que se abre à rede. Sem uma chave certa, só diz o número da sessão. */
export class Recetor {
  private readonly sessao = randomBytes(16).toString('hex');
  /** Os pedidos já vistos, para ninguém repetir um que tenha apanhado na rede. */
  private readonly vistos = new Set<string>();
  private servidor: Server | null = null;
  destino: Destino | null = null;

  constructor(private readonly dono: Dono) {}

  /** Um QR que já serviu deixa de servir. */
  mudarQr(): void {
    if (this.destino) this.destino = { ...this.destino, chave: randomBytes(32).toString('hex') };
  }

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
    this.destino = { endereco, porta: (servidor.address() as AddressInfo).port, chave: randomBytes(32).toString('hex') };
  }

  fechar(): void {
    this.servidor?.close();
    this.servidor?.closeAllConnections();
    this.servidor = null;
    this.destino = null;
  }

  private async responder(pedido: IncomingMessage): Promise<{ estado: number; corpo?: Buffer }> {
    const recusado = { estado: 403, corpo: Buffer.from(this.sessao) };
    const tipo = PEDIDOS.find((p) => pedido.url === `/${p}`);
    if (pedido.method !== 'POST' || !tipo) return recusado;
    const cifrado = await lerCorpo(pedido, TAMANHO_MAXIMO);
    if (!cifrado) return { estado: 413 };

    const iv = cifrado.subarray(0, TAMANHO_IV);
    const aberto = this.abrirPedido(tipo, cifrado);
    if (!aberto) return recusado;
    const { chave, dados } = aberto;
    const id = iv.toString('hex');
    if (this.vistos.has(id)) return recusado;
    this.vistos.add(id);

    const cifrada = (resposta: Uint8Array) => cifrar(chave, resposta, contextoDaResposta(tipo, iv));
    try {
      return { estado: 200, corpo: cifrada(await this.dono.tratar(tipo, dados, chave)) };
    } catch (e) {
      return { estado: 422, corpo: cifrada(Buffer.from(e instanceof Error ? e.message : String(e))) };
    }
  }

  private abrirPedido(tipo: Pedido, cifrado: Buffer): { chave: Buffer; dados: Buffer } | null {
    for (const chave of this.dono.chaves(tipo)) {
      try {
        return { chave, dados: decifrar(chave, cifrado, contextoDoPedido(tipo, this.sessao)) };
      } catch {
        // Não é esta.
      }
    }
    return null;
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
