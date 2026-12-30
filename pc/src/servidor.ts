import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { formatarDataHora, type Bd, type Destino, type Pedido, type Resultado } from 'nucleo';
import { abrirEmMemoria, type BdMemoria } from './bdMemoria';
import { CLIENTE } from './cliente';
import { Cofre, SENHA_MINIMA, SenhaErrada, dataDaCopia, existeCofre } from './cofre';
import { exportarCsv, type Tabela } from './csv';
import { Emparelhamento } from './emparelhamento';
import { ESTILO } from './estilo';
import { html, type Html } from './html';
import {
  lerFiltro,
  moldura,
  paginaCarteira,
  paginaCopias,
  paginaDividas,
  paginaEntrada,
  paginaHistorico,
  paginaLigar,
  type EstadoLigacao,
  type Separador,
} from './paginas';
import { Recetor, lerCorpo } from './recetor';
import { listarPlacas } from './rede';
import { lerRegisto, lerTipo, paginaRegistar } from './registar';

const COOKIE = 'carteira';

const SEGURANCA = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

export interface Programa {
  /** O endereço da página, só acessível neste computador. */
  url: string;
  recetor: Recetor;
  fechar(): void;
}

/** A página só ouve no próprio computador; à rede abre-se apenas o Recetor, e só depois da palavra-passe. */
export async function arrancar(pasta: string, porta = 0): Promise<Programa> {
  const sessao = randomBytes(32).toString('hex');
  let cofre: Cofre | null = null;
  let par: Emparelhamento | null = null;
  let aberta: { nome: string; bd: BdMemoria } | null = null;
  let escolhida: string | null = null;
  let problema: string | null = null;
  /** A última coisa que se fez à mão com o telemóvel. */
  let ultima: string | null = null;
  let mudancas = 0;

  /** Se o telemóvel emparelhado ainda sabe onde está este computador. */
  const emparelhado = (): EstadoLigacao['emparelhado'] => {
    if (!par?.telemovel) return 'nao';
    const { destino } = recetor;
    const { endereco, porta: portaDele } = par.telemovel;
    return destino && (destino.endereco !== endereco || destino.porta !== portaDele) ? 'mudou' : 'sim';
  };

  const guardar = async (dados: Buffer, automatica: boolean) => {
    // Confirma que os dados se abrem antes de os guardar.
    const nova = await abrirEmMemoria(dados);
    try {
      const anterior = cofre!.listar()[0];
      const nome = cofre!.guardar(dados, Date.now(), automatica);
      // Só troca a anterior se for a continuação dela: um telemóvel novo ou reposto não a apaga.
      if (anterior && anterior !== escolhida && (await acoesCriadas(nova)) >= (await acoesCriadas(await abrirCopia(anterior)))) {
        cofre!.substituir(anterior, nome);
      }
    } finally {
      nova.fechar();
    }
  };

  const tratar = async (pedido: Pedido, dados: Buffer): Promise<Uint8Array> => {
    if (pedido === 'emparelhar') {
      const { endereco, porta: portaAtual } = recetor.destino as Destino;
      return par!.criarChave(endereco, portaAtual);
    }
    if (pedido === 'sincronizar') {
      const { resultados } = JSON.parse(dados.toString()) as { resultados: Resultado[] };
      const { registos, mudou } = par!.sincronizar(resultados);
      if (mudou) mudancas++;
      return Buffer.from(JSON.stringify({ registos }));
    }
    if (pedido !== 'repor') {
      await guardar(dados, pedido === 'atualizar');
      mudancas++;
      if (pedido === 'enviar') {
        escolhida = null;
        ultima = `Recebi os dados do telemóvel em ${formatarDataHora(Date.now())}.`;
      }
      return new Uint8Array();
    }
    const nome = paraRepor();
    if (!nome) throw new Error('O computador ainda não tem nenhuma cópia.');
    const copia = cofre!.abrir(nome);
    ultima = `Enviei para o telemóvel a cópia de ${formatarDataHora(dataDaCopia(nome))}. Confirma no telemóvel.`;
    mudancas++;
    return copia;
  };

  const recetor: Recetor = new Recetor({
    chaves(pedido) {
      if (pedido !== 'emparelhar') return par!.chaves();
      // Com um telemóvel já emparelhado, o QR não está à vista e não serve.
      return emparelhado() === 'sim' ? [] : [Buffer.from(recetor.destino!.chave, 'hex')];
    },
    async tratar(pedido, dados, chave) {
      if (pedido !== 'emparelhar' && par!.usou(chave)) {
        recetor.mudarQr();
        ultima = null;
        mudancas++;
      }
      return tratar(pedido, dados);
    },
  });

  const paraRepor = () => escolhida ?? cofre?.listar()[0] ?? null;
  const estado = () => `${mudancas}-${par?.ligado}`;

  const ligar = async (endereco: string | undefined) => {
    try {
      problema = null;
      if (endereco) await recetor.abrir(endereco);
      else problema = 'Este computador não está ligado a nenhuma rede.';
    } catch (e) {
      problema = `Não consegui usar essa placa de rede (${(e as NodeJS.ErrnoException).code ?? e}). Escolhe outra.`;
    }
  };

  const abrirCopia = async (nome: string): Promise<BdMemoria> => {
    if (aberta?.nome !== nome) {
      const bd = await abrirEmMemoria(cofre!.abrir(nome));
      aberta?.bd.fechar();
      aberta = { nome, bd };
    }
    return aberta!.bd;
  };

  const entrar = async (p: URLSearchParams): Promise<string | null> => {
    const senha = p.get('senha') ?? '';
    if (cofre) return cofre.eEsta(senha) ? null : 'A palavra-passe está errada.';
    if (!existeCofre(pasta)) {
      if (senha.length < SENHA_MINIMA) return `Usa pelo menos ${SENHA_MINIMA} caracteres.`;
      if (senha !== p.get('repetida')) return 'As duas palavras-passe não são iguais.';
    }
    try {
      cofre = new Cofre(pasta, senha);
    } catch (e) {
      return e instanceof SenhaErrada ? 'A palavra-passe está errada.' : e instanceof Error ? e.message : String(e);
    }
    par = new Emparelhamento(cofre);
    const placas = listarPlacas();
    // De preferência, a mesma onde o telemóvel o vai procurar.
    const conhecida = placas.find((p) => p.endereco === par!.telemovel?.endereco);
    await ligar((conhecida ?? placas[0])?.endereco);
    return null;
  };

  const servidor = createServer((pedido, resposta) => {
    responder(pedido, resposta).catch((e: unknown) => {
      const texto = e instanceof Error ? e.message : String(e);
      if (resposta.headersSent) return resposta.destroy();
      enviar(resposta, 500, moldura('Erro', html`<h1>Não consegui</h1><p>${texto}</p><p><a href="/">Voltar ao início</a></p>`));
    });
  });

  async function responder(pedido: IncomingMessage, resposta: ServerResponse): Promise<void> {
    const url = new URL(pedido.url ?? '/', 'http://local');
    // Outro site que aponte o seu nome para este computador não consegue ler a página.
    if (pedido.headers.host !== new URL(programa.url).host) return enviar(resposta, 403, 'Endereço errado.', 'text/plain');
    if (url.pathname === '/estilo.css') return enviar(resposta, 200, ESTILO, 'text/css');
    if (url.pathname === '/cliente.js') return enviar(resposta, 200, CLIENTE, 'text/javascript');

    const corpo = pedido.method === 'POST' ? await lerCorpo(pedido, 10_000) : null;
    const campos = new URLSearchParams(corpo?.toString() ?? '');
    const modo = existeCofre(pasta) || cofre ? 'entrar' : 'criar';
    if (pedido.method === 'POST' && url.pathname === '/entrar') {
      const erro = await entrar(campos);
      if (erro) return enviar(resposta, 400, paginaEntrada(modo, pasta, erro));
      resposta.setHeader('Set-Cookie', `${COOKIE}=${sessao}; HttpOnly; SameSite=Strict; Path=/`);
      return ir(resposta, '/');
    }
    const autorizado = (pedido.headers.cookie ?? '').split('; ').includes(`${COOKIE}=${sessao}`);
    if (!cofre || !par || !autorizado) return enviar(resposta, 200, paginaEntrada(modo, pasta));

    const copias = cofre.listar();
    const registar = async (escrito?: { campos: URLSearchParams; erro: string }) => {
      if (!copias[0]) return ir(resposta, '/ligar');
      const conteudo = await paginaRegistar(await abrirCopia(copias[0]), lerTipo(url.searchParams), par!, escrito);
      const cabecalho = { atual: 'registar', dados: dataDaCopia(copias[0]), estado: estado() } as const;
      return enviar(resposta, escrito ? 400 : 200, moldura('Registar', conteudo, cabecalho));
    };

    if (pedido.method === 'POST') {
      if (url.pathname === '/registar') {
        const registo = lerRegisto(campos, Date.now());
        if (typeof registo === 'string') return registar({ campos, erro: registo });
        par.acrescentar(registo);
        mudancas++;
        return ir(resposta, `/registar?tipo=${registo.tipo}`);
      }
      if (url.pathname === '/cancelar') {
        par.cancelar(campos.get('id') ?? '');
        return ir(resposta, `/registar?tipo=${lerTipo(url.searchParams)}`);
      }
      if (url.pathname === '/desemparelhar') {
        par.desemparelhar();
        ultima = null;
      }
      if (url.pathname === '/placa') await ligar(campos.get('endereco') || undefined);
      if (url.pathname === '/para-repor' && cofre.listar().includes(campos.get('copia') ?? '')) escolhida = campos.get('copia');
      return ir(resposta, '/ligar');
    }
    if (url.pathname === '/estado') {
      return enviar(resposta, 200, JSON.stringify({ estado: estado() }), 'application/json');
    }
    if (url.pathname === '/ligar') {
      const pagina = await paginaLigar({
        destino: recetor.destino,
        emparelhado: emparelhado(),
        ligado: par.ligado,
        placas: listarPlacas(),
        problema,
        ultima,
        paraRepor: paraRepor(),
      });
      return enviar(resposta, 200, moldura('Telemóvel', pagina, { atual: 'ligar', estado: estado() }));
    }
    if (url.pathname === '/registar') return registar();

    const nome = url.searchParams.get('copia') ?? copias[0];
    if (!nome || !copias.includes(nome)) return ir(resposta, '/ligar');
    const antiga = nome === copias[0] ? undefined : nome;
    const sufixo = antiga ? `?copia=${encodeURIComponent(antiga)}` : '';
    const mostrar = (titulo: string, atual: Separador, conteudo: Html) =>
      enviar(resposta, 200, moldura(titulo, conteudo, { atual, copia: antiga, dados: dataDaCopia(nome), estado: estado() }));

    switch (url.pathname) {
      case '/':
        return ir(resposta, '/carteira');
      case '/carteira':
        return mostrar('Carteira', 'carteira', await paginaCarteira(await abrirCopia(nome), sufixo));
      case '/dividas':
        return mostrar('Dívidas', 'dividas', await paginaDividas(await abrirCopia(nome), sufixo));
      case '/historico':
        return mostrar('Histórico', 'historico', await paginaHistorico(await abrirCopia(nome), lerFiltro(url.searchParams), sufixo, antiga));
      case '/copias':
        return mostrar('Cópias', 'copias', paginaCopias(copias, pasta, antiga));
      case '/csv/carteira':
      case '/csv/dividas':
      case '/csv/historico': {
        const tabela = url.pathname.slice('/csv/'.length) as Tabela;
        const ficheiro = nome.replace('carteira-', `${tabela}-`).replace('.copia', '.csv');
        resposta.setHeader('Content-Disposition', `attachment; filename="${ficheiro}"`);
        return enviar(resposta, 200, await exportarCsv(await abrirCopia(nome), tabela), 'text/csv');
      }
      default:
        return enviar(resposta, 404, moldura('Não existe', html`<h1>Esta página não existe</h1><p><a href="/">Voltar ao início</a></p>`));
    }
  }

  await new Promise<void>((certo, falhou) => servidor.once('error', falhou).listen(porta, '127.0.0.1', certo));
  const programa: Programa = {
    url: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/`,
    recetor,
    fechar() {
      recetor.fechar();
      servidor.close();
      servidor.closeAllConnections();
      aberta?.bd.fechar();
    },
  };
  return programa;
}

/** Quantas ações já se criaram, mesmo as apagadas. Nunca diminui no mesmo telemóvel. */
async function acoesCriadas(bd: Bd): Promise<number> {
  const [linha] = await bd.ler<{ seq: number }>("SELECT seq FROM sqlite_sequence WHERE name = 'acao'");
  return linha?.seq ?? 0;
}

function enviar(resposta: ServerResponse, estado: number, corpo: string, tipo = 'text/html'): void {
  resposta.writeHead(estado, { ...SEGURANCA, 'Content-Type': `${tipo}; charset=utf-8` }).end(corpo);
}

function ir(resposta: ServerResponse, para: string): void {
  resposta.writeHead(303, { ...SEGURANCA, Location: para }).end();
}
