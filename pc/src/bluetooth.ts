import { BLUETOOTH } from 'nucleo';
import { TAMANHO_MAXIMO, type Recetor } from './recetor';

/**
 * O caminho de reserva. O telemóvel anuncia-se e o computador procura-o: o
 * Chromium, que já vem com o programa, sabe fazê-lo em Windows, Mac e Linux.
 * Corre numa janela que nunca se mostra; aqui só se vê o que ela precisa de fazer.
 */
export interface Pagina {
  /** Corre na página e devolve o resultado, como se alguém lhe tivesse tocado. */
  correr<T>(codigo: string): Promise<T>;
  /** Abre-a de novo. Acaba com qualquer procura que esteja a meio. */
  recomecar(): Promise<void>;
}

const TEMPO_A_PROCURAR = 12_000;
/** Entre procuras, para não gastar bateria nem atrapalhar uns auscultadores. */
const DESCANSO = 6_000;
/** Um telemóvel que não é o nosso não se volta a tentar durante este tempo. */
const IGNORADO = 10 * 60_000;
/** Maior do que o tempo que a app espera entre pedidos. */
const SEM_PEDIDOS = 60_000;

interface Pedido {
  nome: string;
  /** Em base64. */
  corpo: string;
}

export class Bluetooth {
  private parado = false;
  private readonly ignorados = new Map<string, number>();

  constructor(
    private readonly pagina: Pagina,
    private readonly recetor: Recetor,
    private readonly precisa: () => boolean,
    private readonly tempos = { procurar: TEMPO_A_PROCURAR, descanso: DESCANSO, semPedidos: SEM_PEDIDOS },
  ) {}

  /** Dos telemóveis que apareceram, o primeiro que não se sabe que é de outra pessoa. */
  escolher(ids: string[]): string | undefined {
    return ids.find((id) => (this.ignorados.get(id) ?? 0) < Date.now());
  }

  async correr(): Promise<void> {
    while (!this.parado) {
      if (this.precisa()) await this.volta().catch(() => undefined);
      await esperar(this.tempos.descanso);
    }
  }

  parar(): void {
    this.parado = true;
  }

  private async volta(): Promise<void> {
    await this.pagina.recomecar();
    if (!(await this.pagina.correr<boolean>('haBluetooth()'))) return;
    const id = await ate(this.pagina.correr<string>('ligar()'), this.tempos.procurar);
    if (!id) return this.pagina.recomecar();
    try {
      await this.atender(id);
    } finally {
      await this.pagina.recomecar();
    }
  }

  private async atender(id: string): Promise<void> {
    let recusas = 0;
    while (!this.parado) {
      const pedido = await ate(this.pagina.correr<Pedido | null>(`proximo(${TAMANHO_MAXIMO})`), this.tempos.semPedidos);
      if (!pedido) return;
      const antes = this.recetor.aceites;
      const { estado, corpo = Buffer.alloc(0) } = await this.recetor.atender(pedido.nome, Buffer.from(pedido.corpo, 'base64'), 'bluetooth');
      await this.pagina.correr(`responder(${estado}, '${corpo.toString('base64')}')`);
      // A primeira recusa é normal: serve para saber a sessão.
      recusas = this.recetor.aceites > antes ? 0 : recusas + 1;
      if (recusas >= 2) {
        this.ignorados.set(id, Date.now() + IGNORADO);
        return;
      }
    }
  }
}

/** Undefined se passar o tempo. */
async function ate<T>(promessa: Promise<T>, tempo: number): Promise<T | undefined> {
  let relogio: ReturnType<typeof setTimeout>;
  const limite = new Promise<undefined>((certo) => (relogio = setTimeout(() => certo(undefined), tempo)));
  // Se o tempo passar, o que aqui falhar depois já não interessa a ninguém.
  promessa.catch(() => undefined);
  return Promise.race([promessa, limite]).finally(() => clearTimeout(relogio));
}

const esperar = (tempo: number) => new Promise((certo) => setTimeout(certo, tempo).unref());

/** O que corre na janela escondida. O formato das mensagens está em nucleo/src/ligacao.ts. */
export const CLIENTE_BLUETOOTH = `'use strict';
let resposta = null;
let maximo = 20;
let juntos = [];
let tamanho = 0;
let avisar = null;
let caiu = false;

const haBluetooth = async () => !!navigator.bluetooth && navigator.bluetooth.getAvailability();

async function ligar() {
  const aparelho = await navigator.bluetooth.requestDevice({ filters: [{ services: ['${BLUETOOTH.servico}'] }] });
  aparelho.addEventListener('gattserverdisconnected', () => { caiu = true; avisar?.(); });
  const servico = await (await aparelho.gatt.connect()).getPrimaryService('${BLUETOOTH.servico}');
  resposta = await servico.getCharacteristic('${BLUETOOTH.resposta}');
  const pedido = await servico.getCharacteristic('${BLUETOOTH.pedido}');
  pedido.addEventListener('characteristicvaluechanged', (e) => {
    const v = e.target.value;
    juntos.push(new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)));
    tamanho += v.byteLength;
    avisar?.();
  });
  await pedido.startNotifications();
  return aparelho.id;
}

/** O próximo pedido inteiro, ou null se o telemóvel se desligar. */
async function proximo(limite) {
  for (;;) {
    if (tamanho >= 4) {
      const tudo = new Uint8Array(tamanho);
      let i = 0;
      for (const bocado of juntos) { tudo.set(bocado, i); i += bocado.length; }
      juntos = [tudo];
      const vista = new DataView(tudo.buffer);
      const fim = 4 + vista.getUint32(0);
      if (fim > limite || fim < 7) return null;
      if (tamanho >= fim) {
        juntos = [tudo.slice(fim)];
        tamanho -= fim;
        maximo = Math.max(20, vista.getUint16(4));
        const nome = 7 + tudo[6];
        return { nome: new TextDecoder().decode(tudo.subarray(7, nome)), corpo: paraBase64(tudo.subarray(nome, fim)) };
      }
      // Espera pelo que falta sem andar a juntar tudo a cada bocado.
      while (tamanho < fim && !caiu) await new Promise((certo) => (avisar = certo));
    } else if (!caiu) await new Promise((certo) => (avisar = certo));
    if (caiu) return null;
  }
}

async function responder(estado, base64) {
  const corpo = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const tudo = new Uint8Array(6 + corpo.length);
  const vista = new DataView(tudo.buffer);
  vista.setUint32(0, 2 + corpo.length);
  vista.setUint16(4, estado);
  tudo.set(corpo, 6);
  for (let i = 0, n = 1; i < tudo.length; i += maximo, n++) {
    const bocado = tudo.subarray(i, i + maximo);
    // De vez em quando espera que o telemóvel confirme, para não lhe encher a fila.
    if (n % 16 === 0 || i + maximo >= tudo.length) await resposta.writeValueWithResponse(bocado);
    else await resposta.writeValueWithoutResponse(bocado);
  }
}

function paraBase64(bytes) {
  let texto = '';
  for (let i = 0; i < bytes.length; i += 32768) texto += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(texto);
}
`;
