import { createSocket, type Socket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { CONTEXTO_PROCURA, PORTA_PROCURA, TAMANHO_IV, contextoDoAchado } from 'nucleo';
import { cifrar, decifrar } from './cifra';

/** 12 bytes aleatórios e 16 de verificação: a pergunta não leva mais nada. */
const TAMANHO_PERGUNTA = 28;
/** As perguntas que se lembram, para ninguém repetir uma que tenha apanhado. */
const LEMBRADAS = 5_000;
/** O telemóvel repete a pergunta, para o caso de a resposta se perder. */
const A_REPETIR = 5_000;

export interface Procurado {
  /** As chaves de quem pode perguntar. */
  chaves(): Buffer[];
  /** Passa a ouvir no endereço onde o telemóvel o encontrou e devolve a porta. */
  abrir(endereco: string): Promise<number>;
}

/**
 * Responde ao telemóvel que procura este computador, quando o endereço mudou.
 * Ouve em todas as redes, mas a quem não tiver a chave nem responde.
 */
export class Procura {
  private socket: Socket | null = null;
  private readonly vistas = new Map<string, { quem: string; quando: number }>();

  constructor(
    private readonly dono: Procurado,
    private readonly redes = networkInterfaces,
  ) {}

  /** Devolve a porta, ou null se outro programa já a tiver: sem isto, só falta encontrar-se sozinho. */
  abrir(porta = PORTA_PROCURA): Promise<number | null> {
    return new Promise((certo) => {
      const socket = createSocket('udp4');
      socket.once('error', () => {
        socket.close();
        certo(null);
      });
      socket.bind(porta, () => {
        socket.removeAllListeners('error');
        // No Windows, responder a quem já se foi embora dá um erro aqui.
        socket.on('error', () => undefined);
        socket.on('message', (pergunta, quem) => {
          this.responder(pergunta, quem.address).then(
            (resposta) => resposta && this.socket?.send(resposta, quem.port, quem.address),
            () => undefined,
          );
        });
        this.socket = socket;
        certo(socket.address().port);
      });
    });
  }

  fechar(): void {
    this.socket?.close();
    this.socket = null;
  }

  async responder(pergunta: Buffer, quem: string): Promise<Buffer | null> {
    if (pergunta.length !== TAMANHO_PERGUNTA) return null;
    const iv = pergunta.subarray(0, TAMANHO_IV);
    const chave = this.dono.chaves().find((c) => abre(c, pergunta));
    if (!chave) return null;
    const vista = this.vistas.get(iv.toString('hex'));
    if (vista && (vista.quem !== quem || Date.now() - vista.quando > A_REPETIR)) return null;
    if (this.vistas.size >= LEMBRADAS) this.vistas.clear();
    if (!vista) this.vistas.set(iv.toString('hex'), { quem, quando: Date.now() });

    const endereco = enderecoPara(quem, this.redes());
    if (!endereco) return null;
    return cifrar(chave, Buffer.from(String(await this.dono.abrir(endereco))), contextoDoAchado(iv));
  }
}

function abre(chave: Buffer, pergunta: Buffer): boolean {
  try {
    return decifrar(chave, pergunta, CONTEXTO_PROCURA).length === 0;
  } catch {
    return false;
  }
}

/** O endereço deste computador na rede de quem perguntou. */
export function enderecoPara(quem: string, redes: ReturnType<typeof networkInterfaces>): string | null {
  const todos = Object.values(redes).flatMap((enderecos = []) => enderecos.filter((e) => e.family === 'IPv4'));
  return todos.find((e) => emNumero(e.address, e.netmask) === emNumero(quem, e.netmask))?.address ?? null;
}

function emNumero(endereco: string, mascara: string): string {
  const m = mascara.split('.').map(Number);
  return endereco
    .split('.')
    .map((n, i) => Number(n) & m[i]!)
    .join('.');
}
