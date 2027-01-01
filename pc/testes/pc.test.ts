import { createHash, randomBytes } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';
import initSqlJs from 'sql.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BLUETOOTH,
  CONTEXTO_PROCURA,
  MIGRACOES,
  VERSAO_REMOTO,
  contextoDaResposta,
  contextoDoAchado,
  contextoDoPedido,
  criarConta,
  criarDivida,
  escreverQr,
  gravarMovimento,
  gravarJuros,
  gravarRecontagem,
  gravarRemoto,
  lerCarteira,
  lerContas,
  lerQr,
  registarPagamento,
  type Bd,
  type Destino,
  type Pedido,
  type RegistoRemoto,
  type Resultado,
} from 'nucleo';
import { abrirEmMemoria } from '../src/bdMemoria';
import { Bluetooth, CLIENTE_BLUETOOTH, type Pagina } from '../src/bluetooth';
import { cifrar, decifrar } from '../src/cifra';
import { Cofre, listarCopias } from '../src/cofre';
import { exportarCsv } from '../src/csv';
import { html } from '../src/html';
import { lerFiltro, paginaHistorico, paginaInicio } from '../src/paginas';
import { Procura } from '../src/procura';
import { listarPlacas } from '../src/rede';
import { escolherPasta } from '../src/pasta';
import { arrancar, type Programa } from '../src/servidor';

const SENHA = 'cavalo certo bateria';
let pasta: string;
beforeEach(() => void (pasta = mkdtempSync(join(tmpdir(), 'carteira-'))));
afterEach(() => rmSync(pasta, { recursive: true, force: true }));

/** Uma base de dados como a que o telemóvel envia. */
async function dadosDoTelemovel(encher: (bd: Bd) => Promise<unknown> = async () => {}): Promise<Uint8Array> {
  const { Database } = await initSqlJs();
  const vazia = new Database();
  for (const m of MIGRACOES) vazia.exec(m);
  vazia.exec(`PRAGMA user_version = ${MIGRACOES.length}`);
  const bytes = vazia.export();
  // O adaptador não exporta; repete-se o que ele fez, instrução a instrução.
  const copia = new Database(bytes);
  const bd = await abrirEmMemoria(bytes);
  const espelho: Bd = {
    executar: async (s) => (copia.exec(s), bd.executar(s)),
    correr: async (s, p = []) => (copia.run(s, p), bd.correr(s, p)),
    ler: (s, p) => bd.ler(s, p),
    transacao: (t) => bd.transacao(t),
  };
  await encher(espelho);
  return copia.export();
}

const exemplo = (comJuros = true) =>
  dadosDoTelemovel(async (bd) => {
    await gravarRecontagem(bd, { 2000: 3, 50: 2 }, new Date(2026, 11, 30, 10, 0).getTime());
    const { dividaId } = await criarDivida(
      bd,
      { pessoa: '<b>Zé</b>', sentido: 'devem_me', valor: 1250, descricao: '=SOMA(1); "x"' },
      new Date(2026, 11, 30, 11, 0).getTime(),
    );
    await registarPagamento(bd, dividaId, 250, {}, new Date(2026, 11, 30, 12, 0).getTime());
    if (comJuros) await gravarJuros(bd, { minimo: 1000, taxa: 1000 });
  });

it('usa a pasta com o nome novo, a não ser que as cópias já estejam na antiga', () => {
  const [a, b] = [join(pasta, 'a'), join(pasta, 'b')];
  expect(escolherPasta([a, b], {})).toBe(join(a, 'Dan-Wallet'));
  // Uma pasta qualquer chamada Carteira não conta.
  mkdirSync(join(a, 'Carteira'), { recursive: true });
  expect(escolherPasta([a, b], {})).toBe(join(a, 'Dan-Wallet'));
  new Cofre(join(b, 'Carteira'), SENHA).guardar(Buffer.from('x'), Date.now());
  expect(escolherPasta([a, b], {})).toBe(join(b, 'Carteira'));
  expect(escolherPasta([a, b], { CARTEIRA_PASTA: 'outra' })).toBe('outra');
});

describe('cifra e cofre', () => {
  it('só abre com a mesma chave e o mesmo contexto', () => {
    const chave = randomBytes(32);
    const cifrado = cifrar(chave, Buffer.from('olá'), 'a');
    expect(decifrar(chave, cifrado, 'a').toString()).toBe('olá');
    expect(() => decifrar(chave, cifrado, 'b')).toThrow();
    expect(() => decifrar(randomBytes(32), cifrado, 'a')).toThrow();
    for (let i = 0; i < cifrado.length; i++) {
      const mudado = Buffer.from(cifrado);
      mudado[i]! ^= 1;
      expect(() => decifrar(chave, mudado, 'a')).toThrow();
    }
    expect(() => decifrar(chave, cifrado.subarray(0, 20), 'a')).toThrow();
  });

  it('guarda cifrado e reabre com a palavra-passe, mesmo noutra vez', () => {
    const agora = new Date(2026, 11, 30, 10, 0, 5).getTime();
    const cofre = new Cofre(pasta, SENHA);
    const a = cofre.guardar(Buffer.from('SQLite format 3 primeira'), agora);
    const b = cofre.guardar(Buffer.from('segunda'), agora);
    expect(a).toBe('carteira-2026-12-30-100005.copia');
    expect(b).not.toBe(a);
    expect(readFileSync(join(pasta, a)).includes('SQLite')).toBe(false);
    expect(readdirSync(pasta).filter((f) => f.endsWith('.parcial'))).toEqual([]);

    const outra = new Cofre(pasta, SENHA);
    expect(outra.listar()).toEqual([b, a]);
    expect(outra.abrir(a).toString()).toBe('SQLite format 3 primeira');
    expect(() => new Cofre(pasta, 'outra palavra-passe')).toThrow('não abre');
    expect(() => outra.abrir('../../segredo')).toThrow('já não existe');
    writeFileSync(join(pasta, b), 'lixo');
    expect(() => new Cofre(pasta, SENHA)).toThrow('danificado');
  });
});

it('o QR lê-se como se escreveu e recusa outros', () => {
  const destino = { endereco: '192.168.1.20', porta: 41870, chave: 'ab'.repeat(32) };
  expect(lerQr(escreverQr(destino))).toEqual(destino);
  for (const t of ['https://exemplo.pt', 'carteira1:exemplo.pt:80:' + 'ab'.repeat(32), 'carteira1:1.2.3.4:80:abc']) {
    expect(lerQr(t)).toBeNull();
  }
});

it('o Wi-Fi vem antes das placas virtuais', () => {
  const placa = (address: string, mac: string, internal = false) => [
    { address, mac, internal, family: 'IPv4' as const, netmask: '255.255.255.0', cidr: null },
  ];
  const nomes = listarPlacas({
    'Radmin VPN': placa('26.1.1.1', '02:50:60:00:00:01'),
    VMnet8: placa('192.168.80.1', '00:50:56:c0:00:08'),
    'Ethernet 3': placa('192.168.56.1', '0a:00:27:00:00:01'),
    Ethernet: placa('192.168.1.5', 'e4:0d:36:00:00:02'),
    'Wi-Fi 2': placa('192.168.1.6', 'e4:0d:36:00:00:01'),
    Sem: placa('169.254.1.1', 'e4:0d:36:00:00:03'),
    Loopback: placa('127.0.0.1', '00:00:00:00:00:00', true),
  }).map((p) => p.nome);
  expect(nomes.slice(0, 2)).toEqual(['Wi-Fi 2', 'Ethernet']);
  expect(nomes).toHaveLength(5);
});

it('o HTML escapa tudo o que não é HTML', () => {
  expect(html`<p title="${'"><script>'}">${['a&b', html`<i>${"'"}</i>`, null, false, 0]}</p>`.texto).toBe(
    '<p title="&#34;&#62;&#60;script&#62;">a&#38;b<i>&#39;</i>0</p>',
  );
});

it('CSV para o Excel em português', async () => {
  const bd = await abrirEmMemoria(await exemplo());
  const dividas = await exportarCsv(bd, 'dividas');
  expect(dividas.startsWith('\uFEFFPessoa;Sentido;')).toBe(true);
  expect(dividas).toContain(`<b>Zé</b>;Deve-me;"'=SOMA(1); ""x""";10,00;30/12/2026;\r\n`);
  expect(await exportarCsv(bd, 'carteira')).toContain(';3;60,00\r\n');
  expect((await exportarCsv(bd, 'historico')).split('\r\n')).toHaveLength(5);
});

/** Faz de telemóvel e de Chromium: corre o mesmo código que a janela escondida, com um Bluetooth a fingir. */
class AparelhoFalso {
  readonly id = 'telemovel-1';
  private sessao = '';
  private contexto = createContext({});
  private avisos: ((e: unknown) => void) | null = null;
  private cair: (() => void) | null = null;
  private avisarLigado = () => {};
  private readonly ligado = new Promise<void>((certo) => (this.avisarLigado = certo));
  private recebido: Buffer = Buffer.alloc(0);
  private chegou = () => {};

  constructor(private readonly bocado: number) {}

  readonly pagina: Pagina = {
    correr: async (codigo) => runInContext(codigo, this.contexto) as never,
    recomecar: async () => {
      this.cair?.();
      const escrever = async (b: Uint8Array) => {
        if (b.length > this.bocado) throw new Error('bocado grande demais');
        this.recebido = Buffer.concat([this.recebido, b]);
        this.chegou();
      };
      const caracteristicas: Record<string, object> = {
        [BLUETOOTH.resposta]: { writeValueWithResponse: escrever, writeValueWithoutResponse: escrever },
        [BLUETOOTH.pedido]: { addEventListener: (_: string, f: (e: unknown) => void) => (this.avisos = f), startNotifications: async () => this.avisarLigado() },
      };
      const servico = { getCharacteristic: async (c: string) => caracteristicas[c] };
      const bluetooth = {
        getAvailability: async () => true,
        requestDevice: async () => ({
          id: this.id,
          addEventListener: (_: string, f: () => void) => (this.cair = f),
          gatt: { connect: async () => ({ getPrimaryService: async (s: string) => (s === BLUETOOTH.servico ? servico : null) }) },
        }),
      };
      this.contexto = createContext({ navigator: { bluetooth }, TextDecoder, atob, btoa, Uint8Array, DataView });
      runInContext(CLIENTE_BLUETOOTH, this.contexto);
    },
  };

  desligar = () => this.cair?.();

  async pedir(d: Destino, pedido: Pedido, dados: Uint8Array = new Uint8Array()): Promise<{ estado: number; dados: Buffer }> {
    await this.ligado;
    const chave = Buffer.from(d.chave, 'hex');
    for (let vez = 0; vez < 2; vez++) {
      const corpo = cifrar(chave, dados, contextoDoPedido(pedido, this.sessao));
      const r = await this.trocar(pedido, corpo);
      const estado = r.readUInt16BE(4);
      if (estado !== 403) return { estado, dados: decifrar(chave, r.subarray(6), contextoDaResposta(pedido, corpo.subarray(0, 12))) };
      this.sessao = r.subarray(6).toString();
    }
    throw new Error('recusado');
  }

  private async trocar(pedido: Pedido, corpo: Buffer): Promise<Buffer> {
    const inicio = Buffer.alloc(7);
    inicio.writeUInt32BE(3 + pedido.length + corpo.length);
    inicio.writeUInt16BE(this.bocado, 4);
    inicio[6] = pedido.length;
    const tudo = Buffer.concat([inicio, Buffer.from(pedido), corpo]);
    this.recebido = Buffer.alloc(0);
    for (let i = 0; i < tudo.length; i += this.bocado) {
      const b = new Uint8Array(tudo.subarray(i, i + this.bocado));
      this.avisos!({ target: { value: new DataView(b.buffer) } });
    }
    while (this.recebido.length < 4 || this.recebido.length < 4 + this.recebido.readUInt32BE(0)) await new Promise<void>((c) => (this.chegou = c));
    return this.recebido;
  }
}

it('a pergunta de quem procura chega por UDP', async () => {
  const chave = randomBytes(32);
  const procura = new Procura({ chaves: () => [chave], abrir: async () => 4321 });
  const porta = (await procura.abrir(0))!;
  const socket = createSocket('udp4');
  try {
    const pergunta = cifrar(chave, new Uint8Array(), CONTEXTO_PROCURA);
    const resposta = new Promise<Buffer>((certo) => socket.once('message', certo));
    socket.send(pergunta, porta, '127.0.0.1');
    expect(decifrar(chave, await resposta, contextoDoAchado(pergunta.subarray(0, 12))).toString()).toBe('4321');
  } finally {
    socket.close();
    procura.fechar();
  }
});

describe('programa', () => {
  let programa: Programa;
  let cookie = '';
  beforeEach(async () => {
    cookie = '';
    programa = await arrancar(pasta, 0, 0);
  });
  afterEach(() => programa.fechar());

  const pedir = (caminho: string, campos?: Record<string, string>, cabecalhos: Record<string, string> = {}) =>
    fetch(new URL(caminho, programa.url), {
      method: campos ? 'POST' : 'GET',
      body: campos && new URLSearchParams(campos),
      headers: { cookie, ...cabecalhos },
      redirect: 'manual',
    });
  const entrar = async (senha = SENHA, repetida = senha) => {
    const r = await pedir('/entrar', { senha, repetida });
    cookie = r.headers.get('set-cookie')?.split(';')[0] ?? '';
    return r;
  };
  /** Passa a ouvir só no próprio computador. */
  const ligar = async (): Promise<Destino> => {
    await programa.recetor.abrir('127.0.0.1');
    return programa.recetor.destino!;
  };
  const enviarBytes = ({ endereco, porta }: Destino, pedido: string, corpo: Buffer) =>
    fetch(`http://${endereco}:${porta}/${pedido}`, { method: 'POST', body: new Uint8Array(corpo) });
  const lerSessao = async (d: Destino) => (await enviarBytes(d, 'sincronizar', Buffer.alloc(0))).text();
  const cifrarPedido = async (d: Destino, pedido: Pedido, dados: Uint8Array = new Uint8Array(), contexto: Pedido = pedido) =>
    cifrar(Buffer.from(d.chave, 'hex'), dados, contextoDoPedido(contexto, await lerSessao(d)));
  const telemovel = async (d: Destino, pedido: Pedido, dados: Uint8Array = new Uint8Array()) => {
    const corpo = await cifrarPedido(d, pedido, dados);
    const r = await enviarBytes(d, pedido, corpo);
    const resposta = Buffer.from(await r.arrayBuffer());
    if (r.status === 403) return { estado: 403, dados: resposta, corpo };
    const contexto = contextoDaResposta(pedido, corpo.subarray(0, 12));
    return { estado: r.status, dados: decifrar(Buffer.from(d.chave, 'hex'), resposta, contexto), corpo };
  };
  const sincronizar = async (d: Destino, resultados: Resultado[] = [], versao: number | undefined = VERSAO_REMOTO) =>
    (JSON.parse((await telemovel(d, 'sincronizar', Buffer.from(JSON.stringify({ resultados, versao })))).dados.toString()) as { registos: RegistoRemoto[] }).registos;
  /** Entra, lê o QR e fica com a chave definitiva. */
  const emparelhar = async (): Promise<Destino> => {
    if (!cookie) await entrar();
    const qr = await ligar();
    const d = { ...qr, chave: (await telemovel(qr, 'emparelhar')).dados.toString('hex') };
    await sincronizar(d);
    return d;
  };
  const texto = async (caminho: string) => (await (await pedir(caminho)).text()).replaceAll('\u00a0', ' ');

  it('não mostra nada nem se abre à rede sem a palavra-passe', async () => {
    expect(programa.recetor.destino).toBeNull();
    for (const c of ['/', '/carteira', '/ligar', '/csv/historico', '/estado']) {
      expect(await (await pedir(c)).text()).toContain('Cria uma palavra-passe');
    }
    expect((await entrar('curta')).status).toBe(400);
    expect((await entrar(SENHA, 'outra coisa qualquer')).status).toBe(400);
    expect((await entrar()).status).toBe(303);
    const certo = cookie;
    cookie = 'carteira=errado';
    expect(await (await pedir('/ligar')).text()).toContain('Palavra-passe das cópias');
    cookie = certo;
    expect(await (await pedir('/ligar')).text()).toContain('class="qr"');
    expect((await entrar('palavra errada')).status).toBe(400);
  });

  it('recusa um nome de outro site a apontar para aqui', async () => {
    const { port } = new URL(programa.url);
    const { request } = await import('node:http');
    const estado = await new Promise((certo) =>
      request({ host: '127.0.0.1', port, path: '/', headers: { host: `mau.exemplo:${port}` } }, (r) => certo(r.statusCode)).end(),
    );
    expect(estado).toBe(403);
  });

  it('envia, mostra, exporta e repõe exatamente os mesmos dados', async () => {
    const d = await emparelhar();
    const dados = await exemplo();
    expect((await telemovel(d, 'enviar', dados)).estado).toBe(200);

    const carteira = await (await pedir('/carteira')).text();
    expect(carteira.replaceAll('\u00a0', ' ')).toContain('61,00 €');
    const dividas = await (await pedir('/dividas')).text();
    expect(dividas).toContain('&#60;b&#62;Zé');
    expect(dividas).not.toContain('<b>Zé');
    expect(await (await pedir('/historico?texto=ze&tipo=divida')).text()).toContain('2 registos de 3');
    const csv = await pedir('/csv/historico');
    expect(csv.headers.get('content-disposition')).toMatch(/historico-\d{4}-.*\.csv/);

    const vazios = await dadosDoTelemovel();
    await new Promise((r) => setTimeout(r, 1100));
    await telemovel(d, 'enviar', vazios);
    const copias = new Cofre(pasta, SENHA).listar();
    expect(copias).toHaveLength(2);
    const soma = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
    expect(soma((await telemovel(d, 'repor')).dados)).toBe(soma(vazios));
    await pedir('/para-repor', { copia: copias[1]! });
    expect(soma((await telemovel(d, 'repor')).dados)).toBe(soma(dados));
    expect(await (await pedir(`/carteira?copia=${copias[1]}`)).text()).toContain('Estás a ver a cópia de');
  });

  it('guarda as fotografias corrigidas para treinar a câmara, e só essas', async () => {
    const d = await emparelhar();
    const caixas = [{ x: 0.5, y: 0.5, w: 0.1, h: 0.08, denominacao: 200 }];
    const mandar = (mudar: object) => {
      const imagem = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64');
      return telemovel(d, 'exemplo', Buffer.from(JSON.stringify({ nome: '1767100000000', imagem, caixas, ...mudar })));
    };
    expect((await mandar({ nome: '../fora' })).estado).toBe(422);
    expect((await mandar({ imagem: Buffer.from('<html>').toString('base64') })).estado).toBe(422);
    expect((await mandar({ caixas: [{ ...caixas[0], denominacao: 3 }] })).estado).toBe(422);
    expect(readdirSync(pasta)).not.toContain('exemplos');
    expect((await mandar({})).estado).toBe(200);
    expect(readdirSync(join(pasta, 'exemplos'))).toEqual(['1767100000000.jpg', '1767100000000.json']);
    expect(JSON.parse(readFileSync(join(pasta, 'exemplos', '1767100000000.json'), 'utf8'))).toEqual(caixas);
  });

  it('recusa o que não traz a chave, o que é repetido e o que não é da app', async () => {
    const d = await emparelhar();
    const dados = await exemplo();
    const recusado = async (pedido: string, corpo: Buffer) => {
      const r = await enviarBytes(d, pedido, corpo);
      expect(r.status).toBe(403);
      // Só o número da sessão, que não é segredo.
      expect(await r.text()).toMatch(/^[0-9a-f]{32}$/);
    };
    await recusado('enviar', Buffer.from(dados));
    await recusado('enviar', Buffer.alloc(0));
    await recusado('enviar', await cifrarPedido({ ...d, chave: randomBytes(32).toString('hex') }, 'enviar', dados));
    // Um pedido de reposição não serve para enviar.
    await recusado('enviar', await cifrarPedido(d, 'enviar', dados, 'repor'));
    const { corpo } = await telemovel(d, 'enviar', dados);
    await recusado('enviar', corpo);
    const outra = await telemovel(d, 'enviar', Buffer.from('não é uma base de dados'));
    expect(outra.estado).toBe(422);
    expect(outra.dados.toString()).toContain('não é uma cópia desta app');
    expect(new Cofre(pasta, SENHA).listar()).toHaveLength(1);
  });

  it('a cópia de uma app mais antiga fica guardada tal como veio, e abre-se', async () => {
    const d = await emparelhar();
    const { Database } = await initSqlJs();
    const antiga = new Database();
    for (const m of MIGRACOES.slice(0, 4)) antiga.exec(m);
    antiga.exec("PRAGMA user_version = 4; INSERT INTO acao (id, tipo, data, criada_em) VALUES (1, 'gasto', 1, 1); INSERT INTO acao_linha VALUES (1, 500, 2)");
    const dados = antiga.export();
    const original = Buffer.from(dados);
    expect((await telemovel(d, 'atualizar', dados)).estado).toBe(200);
    expect(await texto('/carteira')).toContain('10,00 €');
    expect(new Cofre(pasta, SENHA).abrir(listarCopias(pasta)[0]!).equals(original)).toBe(true);
  });

  it('uma cópia estragada não impede de ver as outras nem de receber mais', async () => {
    const d = await emparelhar();
    new Cofre(pasta, SENHA).guardar(Buffer.from('estragada'), Date.now() - 5000, true);
    expect((await pedir('/carteira')).status).toBe(500);
    expect((await pedir('/copias')).status).toBe(200);
    expect((await telemovel(d, 'atualizar', await exemplo())).estado).toBe(200);
    expect(await texto('/carteira')).toContain('61,00 €');
    expect(listarCopias(pasta)).toHaveLength(2);
  });

  it('emparelha uma só vez, e continua emparelhado depois de fechar o programa', async () => {
    await entrar();
    const qr = await ligar();
    expect(await texto('/ligar')).toContain('class="qr"');
    // A chave do QR não serve para mais nada.
    expect((await telemovel(qr, 'repor')).estado).toBe(403);
    expect((await telemovel(qr, 'enviar', await exemplo())).estado).toBe(403);
    // Enquanto o telemóvel não usar a chave, pode voltar a ler o mesmo QR.
    await telemovel(qr, 'emparelhar');
    const d = await emparelhar();
    expect(await texto('/ligar')).toContain('Emparelhado e ligado');
    expect(await texto('/ligar')).not.toContain('class="qr"');
    expect((await telemovel(qr, 'emparelhar')).estado).toBe(403);

    const apanhado = await cifrarPedido(d, 'enviar', await exemplo());
    await telemovel(d, 'enviar', await exemplo());
    programa.fechar();
    programa = await arrancar(pasta);
    expect(await texto('/')).toContain('Palavra-passe das cópias');
    expect((await entrar('palavra errada')).status).toBe(400);
    expect((await entrar()).status).toBe(303);
    const depois = await ligar();
    expect(await sincronizar({ ...d, porta: depois.porta })).toEqual([]);
    // Um pedido apanhado na rede antes de o programa fechar já não serve.
    expect((await enviarBytes(depois, 'enviar', apanhado)).status).toBe(403);

    await pedir('/desemparelhar', {});
    expect((await telemovel({ ...d, porta: depois.porta }, 'repor')).estado).toBe(403);
    expect(await texto('/ligar')).toContain('class="qr"');
  });

  it('a palavra-passe já conta antes da primeira cópia', async () => {
    await emparelhar();
    programa.fechar();
    programa = await arrancar(pasta);
    cookie = '';
    expect(await texto('/')).toContain('Palavra-passe das cópias');
    expect((await entrar('outra palavra qualquer')).status).toBe(400);
    expect((await entrar()).status).toBe(303);
  });

  it('se o endereço mudar e a app for antiga, volta a mostrar o QR', async () => {
    await emparelhar();
    programa.recetor.destino = { ...programa.recetor.destino!, endereco: '10.0.0.9' };
    expect(await texto('/ligar')).toContain('O endereço deste computador mudou');
    expect(await texto('/ligar')).toContain('class="qr"');
  });

  it('uma app que sabe procurar encontra o computador noutro endereço', async () => {
    const d = await emparelhar();
    await telemovel(d, 'sincronizar', Buffer.from(JSON.stringify({ resultados: [], versao: VERSAO_REMOTO, procura: true })));
    programa.recetor.semRede();
    expect(await texto('/ligar')).not.toContain('class="qr"');

    const pergunta = cifrar(Buffer.from(d.chave, 'hex'), new Uint8Array(), CONTEXTO_PROCURA);
    const resposta = await programa.procura.responder(pergunta, '127.0.0.1');
    const porta = Number(decifrar(Buffer.from(d.chave, 'hex'), resposta!, contextoDoAchado(pergunta.subarray(0, 12))));
    expect(programa.recetor.destino).toMatchObject({ endereco: '127.0.0.1', porta });
    expect(await sincronizar({ ...d, porta })).toEqual([]);

    // O telemóvel repete a pergunta. Repetida por outro, não; nem com outra chave, nem de uma rede onde o computador não está.
    expect(await programa.procura.responder(pergunta, '127.0.0.1')).not.toBeNull();
    expect(await programa.procura.responder(pergunta, '127.0.0.2')).toBeNull();
    expect(await programa.procura.responder(cifrar(randomBytes(32), new Uint8Array(), CONTEXTO_PROCURA), '127.0.0.1')).toBeNull();
    expect(await programa.procura.responder(cifrar(Buffer.from(d.chave, 'hex'), new Uint8Array(), CONTEXTO_PROCURA), '203.0.113.9')).toBeNull();
  });

  it('quem lê o QR também encontra o computador, e o QR não muda por isso', async () => {
    await entrar();
    programa.recetor.semRede();
    const qr = programa.recetor.destino!;
    expect(lerQr(escreverQr(qr))).toEqual(qr);
    expect(await texto('/ligar')).toContain('class="qr"');
    const chave = Buffer.from(qr.chave, 'hex');
    expect(await programa.procura.responder(cifrar(chave, new Uint8Array(), CONTEXTO_PROCURA), '127.0.0.1')).not.toBeNull();
    expect(programa.recetor.destino).toMatchObject({ endereco: '127.0.0.1', chave: qr.chave });
  });

  describe('por Bluetooth', () => {
    it('emparelha, envia e traz uma cópia, aos bocados', async () => {
      await entrar();
      programa.recetor.semRede();
      const aparelho = new AparelhoFalso(61);
      const bluetooth = new Bluetooth(aparelho.pagina, programa.recetor, programa.precisaDeBluetooth, { procurar: 2000, descanso: 5, semPedidos: 2000 });
      void bluetooth.correr();
      try {
        const qr = programa.recetor.destino!;
        const d = { ...qr, chave: (await aparelho.pedir(qr, 'emparelhar')).dados.toString('hex') };
        const dados = await exemplo();
        expect((await aparelho.pedir(d, 'enviar', dados)).estado).toBe(200);
        expect(Buffer.compare((await aparelho.pedir(d, 'repor')).dados, Buffer.from(dados))).toBe(0);
        expect(await texto('/ligar')).toContain('ligado por Bluetooth');
      } finally {
        bluetooth.parar();
        aparelho.desligar();
      }
    });

    it('larga o telemóvel de outra pessoa e deixa de o escolher', async () => {
      await entrar();
      const aparelho = new AparelhoFalso(200);
      const bluetooth = new Bluetooth(aparelho.pagina, programa.recetor, () => true, { procurar: 2000, descanso: 5, semPedidos: 2000 });
      void bluetooth.correr();
      try {
        expect(bluetooth.escolher([aparelho.id])).toBe(aparelho.id);
        await expect(aparelho.pedir({ ...programa.recetor.destino!, chave: 'ab'.repeat(32) }, 'sincronizar')).rejects.toThrow('recusado');
        await expect.poll(() => bluetooth.escolher([aparelho.id])).toBeUndefined();
        expect(bluetooth.escolher([aparelho.id, 'outro'])).toBe('outro');
      } finally {
        bluetooth.parar();
        aparelho.desligar();
      }
    });
  });

  it('um registo feito na página chega ao telemóvel e fica com a resposta', async () => {
    const d = await emparelhar();
    expect((await pedir('/registar')).headers.get('location')).toBe('/ligar');
    await telemovel(d, 'enviar', await exemplo());

    expect((await pedir('/registar?tipo=gasto', { tipo: 'gasto', valor: 'abc', descricao: 'café' })).status).toBe(400);
    await pedir('/registar?tipo=gasto', { tipo: 'gasto', valor: '3,40', descricao: '<i>café' });
    await pedir('/registar?tipo=divida', { tipo: 'divida', valor: '10', pessoa: ' Pai ', sentido: 'eu_devo', juros: 'on', limite: '' });
    await pedir('/registar?tipo=recebimento', { tipo: 'recebimento', valor: '5' });
    let pagina = await texto('/registar');
    expect(pagina).toContain('Devo 20,00 € a Pai');
    expect(pagina).toContain('&#60;i&#62;café');
    const id = /name="id" value="([^"]+)"/.exec(pagina)![1]!;
    await pedir('/cancelar', { id });
    expect(await texto('/registar')).not.toContain('Recebi 5,00');

    // O que está à espera não se perde ao fechar o programa.
    programa.fechar();
    programa = await arrancar(pasta);
    await entrar();
    d.porta = (await ligar()).porta;
    const [gasto, divida] = await sincronizar(d);
    expect(gasto).toMatchObject({ tipo: 'gasto', valor: 340, conta: 1 });
    expect(divida).toMatchObject({ tipo: 'divida', pessoa: 'Pai', valor: 1000, juros: 1000, conta: null, dataLimite: null });
    // Sem resposta, volta a mandá-los; já não se podem cancelar.
    await pedir('/cancelar', { id: gasto!.id });
    expect(await sincronizar(d)).toHaveLength(2);
    expect(await sincronizar(d, [{ id: gasto!.id, erro: null }, { id: divida!.id, erro: 'Só havia 0,00 €' }])).toEqual([]);
    pagina = await texto('/registar');
    expect(pagina).toContain('Entrou às');
    expect(pagina).toContain('Não entrou: Só havia');
  });

  describe('fazer no computador', () => {
    /** Os campos escondidos e o que mais já vier preenchido na página. */
    const campo = (pagina: string, nome: string) => new RegExp(`name="${nome}"[^>]*? value="([^"]*)"`).exec(pagina)?.[1] ?? '';
    const enderecos = (pagina: string, de: string) => [...pagina.matchAll(new RegExp(`href="(/${de}\\?id=[^"]+)"`, 'g'))].map((m) => m[1]!);
    const gravar = async (caminho: string, campos: Record<string, string>) => {
      const r = await pedir(caminho, campos);
      expect(r.status, r.status === 400 ? await r.text() : '').toBe(303);
    };
    let d: Destino;
    beforeEach(async () => {
      d = await emparelhar();
      await telemovel(d, 'enviar', await exemplo());
    });

    it('propõe as notas, deixa corrigi-las e só envia as que foram escolhidas', async () => {
      const calcular = async (campos: Record<string, string>) =>
        (await (await pedir('/registar?tipo=gasto', { valor: '15', calcular: '1', ...campos })).text()).replaceAll('\u00a0', ' ');
      const proposta = await calcular({});
      expect(proposta).toContain('Entregas 20,00 € e recebes 5,00 € de troco');
      const notas_de = campo(proposta, 'notas_de');
      // Entregar duas notas de 20 € refaz o troco.
      expect(await calcular({ notas_de, mudou: 'sai_2000', sai_2000: '2', entra_500: '1' })).toContain('Entregas 40,00 € e recebes 25,00 € de troco');
      const errado = { notas_de, corrigidas: notas_de, sai_2000: '1', entra_200: '2' };
      expect(await calcular(errado)).toContain('Há 1,00 € a mais');
      expect((await pedir('/registar?tipo=gasto', { valor: '15', ...errado })).status).toBe(400);

      await gravar('/registar?tipo=gasto', { valor: '15' });
      await gravar('/registar?tipo=gasto', { valor: '15', ...errado, entra_200: '2', entra_100: '1' });
      expect(await texto('/carteira')).toContain('31,00 €');
      const pedidos = await sincronizar(d);
      expect(pedidos[0]).not.toHaveProperty('troca');
      expect(pedidos[1]).toMatchObject({ troca: { sai: { 2000: 1 }, entra: { 200: 2, 100: 1 } } });
      expect((await pedir('/registar?tipo=gasto', { valor: '500' })).status).toBe(400);
    });

    it('paga uma dívida, em parte e a mais, e mostra logo como fica', async () => {
      const [divida] = enderecos(await texto('/dividas'), 'divida');
      const parte = { falta: '1000', valor: '4', mexe: 'on' };
      await gravar(`${divida}&fazer=parte`, parte);
      const pagina = await texto(divida!);
      expect(pagina).toContain('6,00 €');
      expect(pagina).toContain('à espera');
      expect(await texto('/carteira')).toContain('65,00 €');
      // A página estava aberta desde antes: o que faltava já não é o mesmo.
      expect(await (await pedir(`${divida}&fazer=parte`, parte)).text()).toContain('mudou no telemóvel');

      const aMais = await pedir(`${divida}&fazer=parte`, { falta: '600', valor: '10' });
      expect(aMais.status).toBe(400);
      expect(await aMais.text()).toContain('como dívida ao contrário?');
      await gravar(`${divida}&fazer=parte`, { falta: '600', valor: '10', excesso: '1' });
      expect(await texto('/dividas')).toContain('↑ Eu devo: 4,00 €');
      await gravar(`${divida}&fazer=extra`, { falta: '0', valor: '5', juros: 'on' });
      expect(await texto(divida!)).toContain('15,00 €');
    });

    it('só oferece os juros a quem os ligou na app', async () => {
      expect(await texto('/registar?tipo=divida')).toContain('Com juros');
      await telemovel(d, 'enviar', await exemplo(false));
      expect(await texto('/registar?tipo=divida')).not.toContain('Com juros');
    });

    it('reconta a carteira', async () => {
      const contadas = { tem_2000: '2', tem_50: '2', tem_10: '3' };
      const calculo = (await (await pedir('/recontar', { ...contadas, calcular: '1' })).text()).replaceAll('\u00a0', ' ');
      expect(calculo).toContain('−19,70 €');
      expect(calculo).toContain('menos 1 de');
      expect(await texto('/carteira')).toContain('61,00 €');
      await gravar('/recontar', contadas);
      expect(await texto('/carteira')).toContain('41,30 €');
      expect((await sincronizar(d))[0]).toMatchObject({ tipo: 'recontagem', contadas: { 2000: 2, 50: 2, 10: 3 }, total: 4130 });
    });

    it('altera e apaga o que está no histórico, mesmo o que ainda não chegou ao telemóvel', async () => {
      await gravar('/registar?tipo=gasto', { valor: '20', descricao: 'jantar' });
      const [gasto] = enderecos(await texto('/historico'), 'registo');
      const pagina = await texto(gasto!);
      expect(pagina).toContain('value="jantar"');
      const visto = campo(pagina, 'visto').replaceAll('&#34;', '"');
      const dia = campo(pagina, 'dia');
      await gravar(gasto!, { visto, dia, valor: '40', descricao: 'jantar com o Zé' });
      expect(await texto('/carteira')).toContain('21,00 €');
      expect(await texto('/historico')).toContain('jantar com o Zé');
      expect((await pedir(gasto!, { visto, dia, valor: '20', descricao: '' })).status).toBe(400);
      expect((await pedir(gasto!, { visto, dia: '2999-01-01', valor: '20', descricao: '' })).status).toBe(400);

      const agora = campo(await texto(gasto!), 'visto').replaceAll('&#34;', '"');
      await gravar(gasto!, { visto: agora, apagar: '1' });
      expect(await texto('/carteira')).toContain('61,00 €');
      expect((await pedir(gasto!)).status).toBe(404);

      // Um telemóvel a sério, com outros números, chega ao mesmo resultado.
      const telemovelBd = await abrirEmMemoria(await exemplo());
      await gravarMovimento(telemovelBd, 'entra', { valor: 100, troca: { sai: {}, entra: { 100: 1 } } }, Date.now() - 1000);
      for (const p of await sincronizar(d)) expect(await gravarRemoto(telemovelBd, p, Date.now())).not.toBeNull();
      expect(await lerCarteira(telemovelBd)).toEqual({ 2000: 3, 100: 1, 50: 2 });
    });

    it('desfaz: antes de sair daqui cancela, depois de entrar pede para apagar', async () => {
      await gravar('/registar?tipo=gasto', { valor: '20' });
      const id = campo(await texto('/carteira'), 'id');
      await gravar('/cancelar', { id });
      expect(await texto('/carteira')).toContain('61,00 €');
      expect(await sincronizar(d)).toEqual([]);

      await gravar('/registar?tipo=gasto', { valor: '20' });
      const [pedido] = await sincronizar(d);
      await sincronizar(d, [{ id: pedido!.id, erro: null }]);
      expect(await texto('/carteira')).toContain('41,00 €');
      await gravar('/desfazer', { id: pedido!.id });
      expect(await texto('/carteira')).toContain('61,00 €');
      expect(await sincronizar(d)).toMatchObject([{ tipo: 'apagar', acao: pedido!.id }]);
    });

    it('o que o telemóvel recusa deixa de contar, e o que dependia disso avisa', async () => {
      await gravar('/registar?tipo=divida', { valor: '20', pessoa: 'Pai', sentido: 'devem_me' });
      const divida = enderecos(await texto('/dividas'), 'divida').find((e) => !/id=\d+$/.test(e))!;
      await gravar(`${divida}&fazer=tudo`, { falta: '2000' });
      const [criar] = await sincronizar(d);
      await sincronizar(d, [{ id: criar!.id, erro: 'Não deu.' }]);
      expect(await texto('/dividas')).toContain('↓ Devem-me: 10,00 €');
      expect(await texto('/inicio')).toContain('1 pedido não entrou');
      const lista = await texto('/registar');
      expect(lista).toContain('Não entrou: Não deu.');
      expect(lista).toContain('Assim não vai entrar: Esta dívida já não existe.');
      // Só avisa até se fazer outra coisa.
      await gravar('/registar?tipo=gasto', { valor: '1' });
      expect(await texto('/inicio')).not.toContain('não entrou');
    });

    it('uma app antiga não recebe pedidos que não sabe gravar', async () => {
      await gravar('/registar?tipo=gasto', { valor: '20' });
      expect(await sincronizar(d, [], 1)).toEqual([]);
      expect(await texto('/registar')).toContain('Atualiza a app no telemóvel');
      expect(await sincronizar(d)).toHaveLength(1);
      expect(await texto('/registar')).not.toContain('Atualiza a app no telemóvel');
    });

    it('cria contas, usa-as logo, passa dinheiro, muda-lhes o nome e apaga-as', async () => {
      await gravar('/nova-conta', { nome: ' Clube ', valor: '20' });
      expect((await pedir('/nova-conta', { nome: 'clube', valor: '' })).status).toBe(400);
      let lista = await texto('/contas');
      expect(lista).toContain('41,00 €');
      expect(lista).toContain('à espera');
      const clube = enderecos(lista, 'conta').find((l) => !/id=\d+$/.test(l))!;
      const id = clube.split('id=')[1]!;

      // A conta ainda só existe aqui, mas já se pode escolher.
      await gravar('/registar?tipo=gasto', { valor: '20', conta: id });
      const avisa = async (valor: string) => (await (await pedir('/registar?tipo=gasto', { valor, conta: id, calcular: '1' })).text()).replaceAll('\u00a0', ' ');
      expect(await avisa('20')).toContain('Clube fica com −20,00 €, à custa das outras contas.');
      const calculo = await pedir('/passar', { de: '1', para: id, valor: '11', calcular: '1' });
      expect((await calculo.text()).replaceAll('\u00a0', ' ')).toContain('Meu fica com 30,00 € e Clube com 11,00 €.');
      await gravar('/passar', { de: '1', para: id, valor: '11' });
      expect((await pedir('/passar', { de: id, para: id, valor: '1' })).status).toBe(400);
      expect((await pedir('/passar', { de: id, para: '1', valor: '12' })).status).toBe(400);
      await gravar(clube, { antes: 'Clube', nome: 'Desbravadores' });
      expect(await texto(clube)).toContain('Ainda não está a zero');
      expect((await pedir(clube, { apagar: '1' })).status).toBe(400);
      await gravar('/passar', { de: id, para: '1', valor: '11' });
      await gravar(clube, { apagar: '1' });
      expect((await pedir(clube)).status).toBe(404);
      lista = await texto('/contas');
      expect(enderecos(lista, 'conta')).toEqual(['/conta?id=1']);

      const telemovelBd = await abrirEmMemoria(await exemplo());
      await criarConta(telemovelBd, 'Férias', 500, Date.now() - 1000);
      for (const p of await sincronizar(d)) expect(await gravarRemoto(telemovelBd, p, Date.now())).not.toBeNull();
      expect((await lerContas(telemovelBd)).map((c) => [c.nome, c.saldo])).toEqual([['Meu', 3600], ['Férias', 500]]);
    });

    it('um registo de uma conta já apagada continua a ser dela', async () => {
      await gravar('/nova-conta', { nome: 'Clube', valor: '20' });
      const clube = enderecos(await texto('/contas'), 'conta').find((l) => !/id=\d+$/.test(l))!;
      const id = clube.split('id=')[1]!;
      await gravar('/registar?tipo=gasto', { valor: '20', conta: id, descricao: 'tendas' });
      await gravar(clube, { apagar: '1' });
      const gasto = enderecos(await texto('/historico'), 'registo')[0]!;
      const pagina = await texto(gasto);
      expect(pagina).toMatch(/<option value="[^"]+" selected>Clube/);
      const visto = campo(pagina, 'visto').replaceAll('&#34;', '"');
      await gravar(gasto, { visto, dia: campo(pagina, 'dia'), valor: '20', descricao: 'tendas novas', conta: id });
      expect(await texto('/historico')).toContain('tendas novas · Clube');
    });

    it('a ficha de cada pessoa e a imagem para lhe enviar', async () => {
      await gravar('/registar?tipo=divida', { valor: '4', pessoa: 'Avó & Avô', sentido: 'eu_devo', descricao: 'Pão' });
      const pessoas = await texto('/pessoas');
      expect(pessoas).toContain('Avó &#38; Avô');
      const ficha = await texto(`/pessoa?nome=${encodeURIComponent('avo & avo')}`);
      expect(ficha).toContain('↑ Eu devo');
      expect(ficha).toContain('Pão');
      expect(ficha).toContain('à espera');
      expect(await texto(`/registar?tipo=divida&pessoa=${encodeURIComponent('Avó & Avô')}`)).toContain('value="Avó &#38; Avô"');
      const imagem = await texto(`/imagem?pessoa=${encodeURIComponent('Avó & Avô')}`);
      expect(imagem).toContain('Devo a Avó &#38; Avô 4,00 €');
      const divida = enderecos(await texto('/dividas'), 'divida').find((l) => /id=\d+$/.test(l))!;
      const daDivida = await texto(divida.replace('/divida?id=', '/imagem?divida='));
      expect(daDivida).toContain('&#60;b&#62;Zé&#60;/b&#62; deve-me 10,00 €');
      expect(daDivida).toContain('Pagamento −2,50 €');
      expect((await pedir('/pessoa?nome=Ninguém')).status).toBe(303);
    });

    it('esconde os valores em todas as páginas, e só os volta a mostrar com a palavra-passe', async () => {
      await gravar('/registar?tipo=gasto', { valor: '20' });
      const divida = enderecos(await texto('/dividas'), 'divida')[0]!;
      const registo = enderecos(await texto('/historico'), 'registo')[0]!;
      const paginas = [
        '/inicio', '/carteira', '/contas', '/conta?id=1', '/dividas', divida, `${divida}&fazer=parte`, '/pessoas', '/pessoa?nome=<b>Zé</b>', '/historico',
        registo, '/recontar', '/graficos', '/registar?tipo=gasto', '/passar', '/csv/historico', divida.replace('/divida?id=', '/imagem?divida='),
      ];
      const valores = /\d,\d\d(?!\d)\s?€|value="\d+"|\d+ notas|class="num">\d/;
      expect((await Promise.all(paginas.map(texto))).filter((p) => valores.test(p)).length).toBeGreaterThan(10);
      const r = await pedir('/esconder', { voltar: '/dividas' });
      expect(r.headers.get('location')).toBe('/dividas');
      for (const p of paginas) {
        const pagina = await texto(p);
        // O valor de uma lista de contas é o número dela.
        expect(pagina.replace(/<option value="\d+"/g, ''), p).not.toMatch(valores);
        expect(pagina, p).toContain('Mostrar os valores');
      }
      // A forma dos gráficos e as notas que há também dizem quanto há.
      expect(await texto('/graficos')).toContain('Gráficos tapados');
      expect(await texto('/graficos')).not.toMatch(/class="(desenho|deve|fatia)"/);
      expect(await texto('/inicio')).toContain('Carteira fechada');
      expect(await texto('/inicio')).not.toContain('class="notas"');
      expect(await (await pedir('/registar?tipo=gasto', { valor: '15', calcular: '1' })).text()).not.toContain('sai_2000');
      expect(await (await pedir('/registar?tipo=gasto', { valor: '900' })).text()).toMatch(/role="alert">[^<]*••••/);
      expect((await pedir('/recontar', { tem_2000: '1' })).status).toBe(200);
      await gravar('/registar?tipo=recebimento', { valor: '5' });
      expect(await sincronizar(d)).toHaveLength(2);

      // Fica escondido mesmo que se feche o programa.
      programa.fechar();
      programa = await arrancar(pasta);
      await entrar();
      expect(await texto('/inicio')).toContain('••••');
      expect((await pedir('/mostrar', { senha: 'outra qualquer', voltar: '/' })).status).toBe(400);
      expect(await texto('/inicio')).toContain('••••');
      expect((await pedir('/mostrar', { senha: SENHA, voltar: '//mau.pt' })).headers.get('location')).toBe('/');
      expect(await texto('/inicio')).toContain('46,00 €');
    });

    it('a categoria grava-se, corrige-se e aparece nos gráficos', async () => {
      await gravar('/registar?tipo=gasto', { valor: '20', categoria: 'comida' });
      await gravar('/registar?tipo=gasto', { valor: '20', categoria: '' });
      await gravar('/registar?tipo=recebimento', { valor: '5' });
      let pagina = await texto('/graficos');
      expect(pagina).toMatch(/gastaste[^]*class="total">40,00 €/);
      expect(pagina).toContain('Comida levou 50% do que gastaste');
      expect(pagina).toContain('Zé');
      expect(pagina).not.toContain('aria-current=&#34;');
      const [, , gasto] = enderecos(await texto('/historico'), 'registo');
      pagina = await texto(gasto!);
      expect(pagina).toMatch(/value="comida" checked/);
      const campos = { visto: campo(pagina, 'visto').replaceAll('&#34;', '"'), dia: campo(pagina, 'dia'), valor: '20', descricao: '' };
      await gravar(gasto!, { ...campos, categoria: 'lazer' });
      expect(await texto('/graficos')).toContain('Lazer levou 50%');
      expect(await texto('/historico?texto=lazer&tipo=gasto')).toContain('1 registo de');
      const pedidos = await sincronizar(d);
      expect(pedidos.map((p) => ('edicao' in p ? p.edicao.categoria : 'categoria' in p ? p.categoria : 'nada'))).toEqual(['comida', null, 'nada', 'lazer']);
      for (const p of ['periodo=semestre', 'periodo=ano&recuo=1', 'periodo=x&recuo=-1', 'recuo=999']) expect((await pedir(`/graficos?${p}`)).status, p).toBe(200);
    });

    it('uma cópia antiga é só para ver', async () => {
      await new Promise((r) => setTimeout(r, 1100));
      await telemovel(d, 'enviar', await exemplo());
      const antiga = `copia=${listarCopias(pasta)[1]}`;
      await gravar('/registar?tipo=gasto', { valor: '20' });
      expect(await texto(`/carteira?${antiga}`)).toContain('61,00 €');
      expect(await texto(`/carteira?${antiga}`)).not.toContain('Recontar');
      expect(await texto(`/historico?${antiga}`)).not.toContain('/registo?');
      expect(await texto(`/inicio?${antiga}`)).not.toContain('/registar?');
      expect(await texto(`/contas?${antiga}`)).not.toContain('Nova conta');
      expect(await texto(`/pessoa?nome=<b>Zé</b>&${antiga}`)).not.toContain('Enviar imagem');
      const [divida] = enderecos(await texto(`/dividas?${antiga}`), 'divida');
      expect(divida).toContain('copia=');
      expect(await texto(divida!.replace('&#38;', '&'))).not.toContain('O que aconteceu?');
    });
  });

  it('das cópias automáticas fica a última de cada dia, e um telemóvel vazio não a apaga', async () => {
    const d = await emparelhar();
    const nomes = () => listarCopias(pasta);
    await telemovel(d, 'enviar', await exemplo());
    const [manual] = nomes();
    await telemovel(d, 'atualizar', await exemplo());
    const [primeira] = nomes();
    await telemovel(d, 'atualizar', await exemplo());
    const [segunda] = nomes();
    expect(nomes()).toEqual([segunda, manual]);
    expect(segunda).not.toBe(primeira);
    await telemovel(d, 'atualizar', await dadosDoTelemovel());
    expect(nomes()).toHaveLength(3);
    expect(nomes()).toContain(segunda);
    // A que está escolhida para repor também não.
    await telemovel(d, 'atualizar', await exemplo());
    const [escolhida] = nomes();
    await pedir('/para-repor', { copia: escolhida! });
    await telemovel(d, 'atualizar', await exemplo());
    expect(nomes()).toContain(escolhida);
  });
});

it('os dados lidos em memória são os do telemóvel', async () => {
  const bd = await abrirEmMemoria(await exemplo());
  expect(await lerCarteira(bd)).toEqual({ 2000: 3, 50: 2 });
});

it('as contas aparecem na carteira, no histórico e no CSV', async () => {
  const semContas = await abrirEmMemoria(await exemplo());
  expect((await paginaInicio(semContas, '', false)).texto).not.toContain('Contas');
  semContas.fechar();

  const bd = await abrirEmMemoria(
    await dadosDoTelemovel(async (b) => {
      await gravarRecontagem(b, { 2000: 3 }, 1);
      const { contaId } = await criarConta(b, '=Clube', 1000, 2);
      await gravarMovimento(b, 'sai', { valor: 2000, conta: contaId, troca: { sai: { 2000: 1 }, entra: {} } }, 3);
    }),
  );
  const simples = (t: string) => t.replaceAll('\u00a0', ' ');
  const carteira = simples((await paginaInicio(bd, '', false)).texto);
  expect(carteira).toContain('Contas');
  expect(carteira).toContain('<strong class="erro">−10,00 €</strong>');
  expect(carteira).toContain('50,00 €');
  const historico = async (p: string) => simples((await paginaHistorico(bd, lerFiltro(new URLSearchParams(p)), '')).texto);
  expect(await historico('conta=2')).toContain('2 registos de 3');
  expect(await historico('tipo=transferencia')).toContain('Passei de Meu para =Clube');
  expect(await exportarCsv(bd, 'carteira')).toContain("Conta;;Valor\r\nMeu;;50,00\r\n'=Clube;;-10,00\r\n");
  const csv = await exportarCsv(bd, 'historico');
  expect(csv).toContain(';-20,00;\'=Clube;;\r\n');
  expect(csv).toContain(';Meu → =Clube;10,00;\r\n');
  bd.fechar();
});
