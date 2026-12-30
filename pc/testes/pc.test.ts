import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import initSqlJs from 'sql.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  MIGRACOES,
  contextoDaResposta,
  contextoDoPedido,
  criarConta,
  criarDivida,
  escreverQr,
  gravarMovimento,
  gravarRecontagem,
  lerCarteira,
  lerQr,
  registarPagamento,
  type Bd,
  type Destino,
  type Pedido,
} from 'nucleo';
import { abrirEmMemoria } from '../src/bdMemoria';
import { cifrar, decifrar } from '../src/cifra';
import { Cofre } from '../src/cofre';
import { exportarCsv } from '../src/csv';
import { html } from '../src/html';
import { lerFiltro, paginaCarteira, paginaHistorico } from '../src/paginas';
import { listarPlacas } from '../src/rede';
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

const exemplo = () =>
  dadosDoTelemovel(async (bd) => {
    await gravarRecontagem(bd, { 2000: 3, 50: 2 }, new Date(2026, 11, 30, 10, 0).getTime());
    const { dividaId } = await criarDivida(
      bd,
      { pessoa: '<b>Zé</b>', sentido: 'devem_me', valor: 1250, descricao: '=SOMA(1); "x"' },
      new Date(2026, 11, 30, 11, 0).getTime(),
    );
    await registarPagamento(bd, dividaId, 250, {}, new Date(2026, 11, 30, 12, 0).getTime());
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

describe('programa', () => {
  let programa: Programa;
  let cookie = '';
  beforeEach(async () => {
    cookie = '';
    programa = await arrancar(pasta);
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
  const telemovel = async (d: Destino, pedido: Pedido, dados: Uint8Array = new Uint8Array()) => {
    const chave = Buffer.from(d.chave, 'hex');
    const corpo = cifrar(chave, dados, contextoDoPedido(pedido));
    const r = await enviarBytes(d, pedido, corpo);
    const resposta = Buffer.from(await r.arrayBuffer());
    return { estado: r.status, dados: decifrar(chave, resposta, contextoDaResposta(pedido, corpo.subarray(0, 12))), corpo };
  };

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
    expect(await (await pedir('/ligar')).text()).toContain('<svg');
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
    await entrar();
    const d = await ligar();
    const dados = await exemplo();
    expect((await telemovel(d, 'enviar', dados)).estado).toBe(200);
    expect(await (await pedir('/estado')).json()).toMatchObject({ numero: 1, recebida: true });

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

  it('recusa o que não traz a chave, o que é repetido e o que não é da app', async () => {
    await entrar();
    const d = await ligar();
    const dados = await exemplo();
    const recusado = async (pedido: string, corpo: Buffer) => {
      const r = await enviarBytes(d, pedido, corpo);
      expect(r.status).toBe(403);
      expect((await r.arrayBuffer()).byteLength).toBe(0);
    };
    await recusado('enviar', Buffer.from(dados));
    await recusado('enviar', Buffer.alloc(0));
    await recusado('enviar', cifrar(randomBytes(32), dados, contextoDoPedido('enviar')));
    // Um pedido de reposição não serve para enviar.
    await recusado('enviar', cifrar(Buffer.from(d.chave, 'hex'), dados, contextoDoPedido('repor')));
    const { corpo } = await telemovel(d, 'enviar', dados);
    await recusado('enviar', corpo);
    const outra = await telemovel(d, 'enviar', Buffer.from('não é uma base de dados'));
    expect(outra.estado).toBe(422);
    expect(outra.dados.toString()).toContain('não é uma cópia desta app');
    expect(new Cofre(pasta, SENHA).listar()).toHaveLength(1);
  });

  it('cada arranque tem outra chave, e a palavra-passe continua a abrir as cópias', async () => {
    await entrar();
    const antes = await ligar();
    await telemovel(antes, 'enviar', await exemplo());
    programa.fechar();
    programa = await arrancar(pasta);
    expect(await (await pedir('/')).text()).toContain('Palavra-passe das cópias');
    expect((await entrar('palavra errada')).status).toBe(400);
    expect((await entrar()).status).toBe(303);
    const depois = await ligar();
    expect(depois.chave).not.toBe(antes.chave);
    expect((await enviarBytes(depois, 'repor', cifrar(Buffer.from(antes.chave, 'hex'), new Uint8Array(), contextoDoPedido('repor')))).status).toBe(403);
    expect((await pedir('/')).headers.get('location')).toBe('/carteira');
  });
});

it('os dados lidos em memória são os do telemóvel', async () => {
  const bd = await abrirEmMemoria(await exemplo());
  expect(await lerCarteira(bd)).toEqual({ 2000: 3, 50: 2 });
});

it('as contas aparecem na carteira, no histórico e no CSV', async () => {
  const semContas = await abrirEmMemoria(await exemplo());
  expect((await paginaCarteira(semContas, '')).texto).not.toContain('Contas');
  semContas.fechar();

  const bd = await abrirEmMemoria(
    await dadosDoTelemovel(async (b) => {
      await gravarRecontagem(b, { 2000: 3 }, 1);
      const { contaId } = await criarConta(b, '=Clube', 1000, 2);
      await gravarMovimento(b, 'sai', { valor: 2000, conta: contaId, troca: { sai: { 2000: 1 }, entra: {} } }, 3);
    }),
  );
  const simples = (t: string) => t.replaceAll('\u00a0', ' ');
  const carteira = simples((await paginaCarteira(bd, '')).texto);
  expect(carteira).toContain('Contas');
  expect(carteira).toContain('<strong class="erro">−10,00 €</strong>');
  expect(carteira).toContain('50,00 €');
  const historico = async (p: string) => simples((await paginaHistorico(bd, lerFiltro(new URLSearchParams(p)), '')).texto);
  expect(await historico('conta=2')).toContain('2 registos de 3');
  expect(await historico('tipo=transferencia')).toContain('Passei de Meu para =Clube');
  expect(await exportarCsv(bd, 'carteira')).toContain("Conta;;Valor\r\nMeu;;50,00\r\n'=Clube;;-10,00\r\n");
  const csv = await exportarCsv(bd, 'historico');
  expect(csv).toContain(';-20,00;\'=Clube;\r\n');
  expect(csv).toContain(';Meu → =Clube;10,00\r\n');
  bd.fechar();
});
