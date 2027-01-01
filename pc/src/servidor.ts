import { randomBytes, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import {
  ErroExcesso,
  acaoDaRef,
  criarFila,
  dividaDaRef,
  formatarDataHora,
  imagemDaDivida,
  imagemDaPessoa,
  lerDetalhe,
  type Bd,
  type Destino,
  type Pedida,
  type Pedido,
  type RegistoRemoto,
  type Resultado,
} from 'nucleo';
import { abrirEmMemoria, type BdMemoria } from './bdMemoria';
import { CLIENTE_BLUETOOTH } from './bluetooth';
import { CLIENTE } from './cliente';
import { Cofre, SENHA_MINIMA, SenhaErrada, dataDaCopia, existeCofre } from './cofre';
import { FORMULARIOS_DAS_CONTAS, paginaContas } from './contas';
import { exportarCsv, type Tabela } from './csv';
import { Emparelhamento } from './emparelhamento';
import { ESTILO } from './estilo';
import { guardarExemplo } from './exemplos';
import { barraDaFila, listaDaFila } from './fila';
import { graficosTapados, lerPeriodo, paginaGraficos } from './graficos';
import { FORMULARIOS as DOS_REGISTOS, detalheDaDivida, pedirParaApagar } from './formularios';
import { html, type Html } from './html';
import { CLIENTE_IMAGEM, paginaImagem } from './imagem';
import {
  acharPessoa,
  lerFiltro,
  moldura,
  paginaCarteira,
  paginaCopias,
  paginaDividas,
  paginaEntrada,
  paginaHistorico,
  paginaInicio,
  paginaLigar,
  paginaMostrar,
  paginaPessoa,
  paginaPessoas,
  type Cabecalho,
  type EstadoLigacao,
  type Separador,
} from './paginas';
import { NaoExiste, avisoEscondidos, lerVoltar, type Contexto, type Escrito } from './pecas';
import { Procura } from './procura';
import { Recetor, lerCorpo } from './recetor';
import { listarPlacas } from './rede';
import { Vista, lerRef } from './vista';

const COOKIE = 'carteira';
const FORMULARIOS = { ...DOS_REGISTOS, ...FORMULARIOS_DAS_CONTAS };

const SEGURANCA = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

/** Quanto se espera pelo telemóvel na rede antes de o procurar por Bluetooth. */
const VEZ_DA_REDE = 15_000;

export interface Programa {
  /** O endereço da página, só acessível neste computador. */
  url: string;
  recetor: Recetor;
  procura: Procura;
  /** Se vale a pena procurar o telemóvel por Bluetooth. */
  precisaDeBluetooth(): boolean;
  fechar(): void;
}

/** A página só ouve no próprio computador; à rede abre-se apenas o Recetor, e só depois da palavra-passe. */
export async function arrancar(pasta: string, porta = 0, portaProcura?: number): Promise<Programa> {
  const sessao = randomBytes(32).toString('hex');
  let cofre: Cofre | null = null;
  let par: Emparelhamento | null = null;
  let aberta: { nome: string; bd: BdMemoria } | null = null;
  let escolhida: string | null = null;
  let problema: string | null = null;
  /** A última coisa que se fez à mão com o telemóvel. */
  let ultima: string | null = null;
  let mudancas = 0;
  let abertoEm = Infinity;
  let vista: { chave: string; dados: Vista } | null = null;
  /** As páginas e as cópias que chegam usam os mesmos dados em memória, uma de cada vez. */
  const umDeCadaVez = criarFila();

  /** Se o telemóvel emparelhado ainda sabe onde está este computador. */
  const emparelhado = (): EstadoLigacao['emparelhado'] => {
    if (!par?.telemovel) return 'nao';
    const { destino } = recetor;
    const { endereco, porta: portaDele, procura: sabeProcurar } = par.telemovel;
    if (sabeProcurar) return 'sim';
    return destino && (destino.endereco !== endereco || destino.porta !== portaDele) ? 'mudou' : 'sim';
  };

  const guardar = async (dados: Buffer, automatica: boolean) => {
    // Confirma que os dados se abrem antes de os guardar.
    const nova = await abrirEmMemoria(dados);
    try {
      const anterior = cofre!.listar()[0];
      const nome = cofre!.guardar(dados, Date.now(), automatica);
      // Só troca a anterior se for a continuação dela: um telemóvel novo ou reposto não a apaga.
      // Uma que não se consiga abrir também fica, para não impedir de receber as seguintes.
      const jaTinha = anterior && anterior !== escolhida ? await abrirCopia(anterior).then(acoesCriadas, () => Infinity) : Infinity;
      if ((await acoesCriadas(nova)) >= jaTinha) cofre!.substituir(anterior!, nome);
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
      const { resultados, versao, procura } = JSON.parse(dados.toString()) as { resultados: Resultado[]; versao?: number; procura?: boolean };
      if (procura) par!.sabeProcurar();
      const { registos, mudou } = par!.sincronizar(resultados, versao);
      if (mudou) mudancas++;
      return Buffer.from(JSON.stringify({ registos }));
    }
    if (pedido === 'exemplo') {
      guardarExemplo(join(pasta, 'exemplos'), JSON.parse(dados.toString()));
      return new Uint8Array();
    }
    if (pedido !== 'repor') {
      await umDeCadaVez(() => guardar(dados, pedido === 'atualizar'));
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
    async tratar(pedido, dados, chave, via) {
      if (pedido !== 'emparelhar' && par!.usou(chave, via)) {
        recetor.mudarQr();
        ultima = null;
        mudancas++;
      }
      return tratar(pedido, dados);
    },
  });

  const procura = new Procura({
    // Também responde a quem acabou de ler o QR.
    chaves: () => [...(par?.chaves() ?? []), ...(recetor.destino && emparelhado() !== 'sim' ? [Buffer.from(recetor.destino.chave, 'hex')] : [])],
    async abrir(endereco) {
      if (recetor.destino?.endereco !== endereco) {
        await ligar(endereco);
        mudancas++;
      }
      return recetor.destino!.porta;
    },
  });

  const paraRepor = () => escolhida ?? cofre?.listar()[0] ?? null;
  const estado = () => `${mudancas}-${par?.ligado}-${par?.via}`;

  const ligar = async (endereco: string | undefined) => {
    try {
      problema = null;
      if (endereco) await recetor.abrir(endereco);
      else {
        recetor.semRede();
        problema = 'Este computador não está ligado a nenhuma rede. Só se ligam por Bluetooth.';
      }
    } catch (e) {
      recetor.semRede();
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

  /** A cópia mais recente, com o que ainda está à espera do telemóvel. */
  const abrirVista = async (nome: string): Promise<Vista> => {
    const chave = `${nome}/${par!.versao}`;
    if (vista?.chave !== chave) {
      const dados = await Vista.abrir(cofre!.abrir(nome), par!.fila);
      vista?.dados.bd.fechar();
      vista = { chave, dados };
    }
    return vista!.dados;
  };

  /** Experimenta o pedido aqui e, se der certo, põe-no à espera do telemóvel. */
  const pedirAoTelemovel = async (dados: Vista, pedida: Pedida) => {
    const registo: RegistoRemoto = { ...pedida, id: randomUUID(), data: Date.now() };
    await dados.fazer(registo);
    par!.acrescentar(registo);
    mudancas++;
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
    await procura.abrir(portaProcura);
    abertoEm = Date.now();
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
    if (url.pathname === '/bluetooth') return enviar(resposta, 200, '<!doctype html><title>Bluetooth</title><script src="/bluetooth.js"></script>');
    if (url.pathname === '/bluetooth.js') return enviar(resposta, 200, CLIENTE_BLUETOOTH, 'text/javascript');
    if (url.pathname === '/imagem.js') return enviar(resposta, 200, CLIENTE_IMAGEM, 'text/javascript');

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

    if (url.pathname === '/estado') {
      return enviar(resposta, 200, JSON.stringify({ estado: estado() }), 'application/json');
    }
    return umDeCadaVez(() => mostrarPagina(pedido.method === 'POST' ? campos : null, url, resposta, cofre!, par!));
  }

  async function mostrarPagina(
    campos: URLSearchParams | null,
    url: URL,
    resposta: ServerResponse,
    cofre: Cofre,
    par: Emparelhamento,
  ): Promise<void> {
    const { escondidos } = par;
    const aqui = url.pathname + url.search;
    const paginaCom = (titulo: string, conteudo: Html, cabecalho: Partial<Cabecalho>, codigo = 200) =>
      enviar(resposta, codigo, moldura(titulo, conteudo, { estado: estado(), escondidos, voltar: aqui, ...cabecalho }));

    if (url.pathname === '/esconder' && campos) {
      par.escondidos = true;
      mudancas++;
      return ir(resposta, lerVoltar(campos));
    }
    if (url.pathname === '/mostrar') {
      const voltar = lerVoltar(campos ?? url.searchParams);
      const certa = !!campos && cofre.eEsta(campos.get('senha') ?? '');
      if (certa) {
        par.escondidos = false;
        mudancas++;
      }
      if (certa || !escondidos) return ir(resposta, voltar);
      const conteudo = paginaMostrar(voltar, campos ? 'A palavra-passe está errada.' : undefined);
      return paginaCom('Mostrar os valores', conteudo, { atual: 'inicio', voltar }, campos ? 400 : 200);
    }

    const copias = cofre.listar();
    const [recente] = copias;
    const formulario = Object.hasOwn(FORMULARIOS, url.pathname) ? FORMULARIOS[url.pathname] : undefined;
    // Uma cópia antiga é só para ver.
    if (formulario && !url.searchParams.has('copia')) {
      if (!recente) return ir(resposta, '/ligar');
      const dados = await abrirVista(recente);
      const contexto: Contexto = { bd: dados.bd, marcas: await dados.marcas(par.fila), url: url.searchParams, escondidos };
      const { titulo, separador: atual } = formulario;
      const semValores = escondidos && formulario.semValores;
      const mostrar = async (escrito?: Escrito) => {
        const pagina = await (semValores ? semValores(contexto) : formulario.pagina(contexto, escrito));
        const conteudo = atual === 'registar' ? html`${pagina} ${listaDaFila(par, dados)}` : pagina;
        const barra = atual === 'registar' ? undefined : barraDaFila(par, dados, aqui);
        return paginaCom(titulo, conteudo, { atual, dados: dataDaCopia(recente), barra }, escrito?.erro ? 400 : 200);
      };
      try {
        if (!campos || semValores) return await mostrar();
        if (campos.has('calcular')) return await mostrar({ campos });
        try {
          await pedirAoTelemovel(dados, await formulario.ler(contexto, campos));
        } catch (e) {
          if (e instanceof NaoExiste) throw e;
          return await mostrar({ campos, erro: e instanceof Error ? e.message : String(e), excesso: e instanceof ErroExcesso });
        }
        return ir(resposta, formulario.depois(contexto));
      } catch (e) {
        if (!(e instanceof NaoExiste)) throw e;
        const conteudo = html`<h1>${e.message}</h1><p><a href="/${atual}">Voltar</a></p>`;
        return paginaCom(titulo, conteudo, { atual, barra: barraDaFila(par, dados, `/${atual}`) }, 404);
      }
    }

    if (campos) {
      if (url.pathname === '/cancelar') {
        par.cancelar(campos.get('id') ?? '');
        mudancas++;
        return ir(resposta, lerVoltar(campos));
      }
      if (url.pathname === '/desfazer' && recente) {
        const dados = await abrirVista(recente);
        const ref = campos.get('id') ?? '';
        const id = await acaoDaRef(dados.bd, ref);
        const registo = id === null ? null : await lerDetalhe(dados.bd, id);
        // Se já houver outros registos agarrados a este, a página dele explica o que se perde.
        if (registo && registo.levaConsigo === 0) await pedirAoTelemovel(dados, pedirParaApagar(registo, ref));
        else return ir(resposta, `/registo?id=${encodeURIComponent(ref)}`);
        return ir(resposta, lerVoltar(campos));
      }
      if (url.pathname === '/desemparelhar') {
        par.desemparelhar();
        ultima = null;
      }
      if (url.pathname === '/placa') await ligar(campos.get('endereco') || undefined);
      if (url.pathname === '/para-repor' && cofre.listar().includes(campos.get('copia') ?? '')) escolhida = campos.get('copia');
      return ir(resposta, '/ligar');
    }
    if (url.pathname === '/ligar') {
      const pagina = await paginaLigar({
        destino: recetor.destino,
        emparelhado: emparelhado(),
        ligado: par.ligado && par.via,
        placas: listarPlacas(),
        problema,
        ultima,
        paraRepor: paraRepor(),
      });
      return paginaCom('Telemóvel', pagina, { atual: 'ligar', vivo: true });
    }
    const nome = url.searchParams.get('copia') ?? copias[0];
    if (!nome || !copias.includes(nome)) return ir(resposta, '/ligar');
    const antiga = nome === copias[0] ? undefined : nome;
    const sufixo = antiga ? `?copia=${encodeURIComponent(antiga)}` : '';
    if (url.pathname === '/copias') {
      // Não abre nenhuma: se a mais recente estiver estragada, é aqui que se escolhe outra.
      return paginaCom('Cópias', paginaCopias(copias, pasta, antiga), { atual: 'copias', copia: antiga, dados: dataDaCopia(nome), vivo: !antiga });
    }
    const dados = antiga ? null : await abrirVista(nome);
    const bd = dados?.bd ?? (await abrirCopia(nome));
    const marcas = dados && !url.pathname.startsWith('/csv/') ? await dados.marcas(par.fila) : undefined;
    const mostrar = (titulo: string, atual: Separador, conteudo: Html, vivo = !antiga) => {
      return paginaCom(titulo, conteudo, { atual, copia: antiga, dados: dataDaCopia(nome), vivo, barra: dados ? barraDaFila(par, dados, aqui) : undefined });
    };
    // Um ficheiro ou uma imagem sem os valores não servia para nada.
    if (escondidos && (url.pathname.startsWith('/csv/') || url.pathname === '/imagem')) {
      return mostrar('Valores escondidos', 'inicio', html`<h1>Valores escondidos</h1>${avisoEscondidos(url.pathname === '/imagem' ? aqui : '/')}`, false);
    }

    switch (url.pathname) {
      case '/':
        return ir(resposta, '/inicio');
      case '/inicio':
        return mostrar('Início', 'inicio', await paginaInicio(bd, sufixo, escondidos, marcas));
      case '/carteira':
        return mostrar('Carteira', 'inicio', await paginaCarteira(bd, sufixo, escondidos, marcas));
      case '/contas':
        return mostrar('Contas', 'contas', await paginaContas(bd, sufixo, marcas));
      case '/dividas':
        return mostrar('Dívidas', 'dividas', await paginaDividas(bd, sufixo, marcas));
      case '/divida': {
        const divida = await dividaDaRef(bd, lerRef(url.searchParams.get('id')));
        return divida ? mostrar('Dívida', 'dividas', await detalheDaDivida(bd, divida)) : ir(resposta, `/dividas${sufixo}`);
      }
      case '/pessoas':
        return mostrar('Pessoas', 'dividas', await paginaPessoas(bd, sufixo));
      case '/pessoa': {
        const id = await acharPessoa(bd, url.searchParams.get('nome') ?? '');
        return id === null ? ir(resposta, `/pessoas${sufixo}`) : mostrar('Pessoa', 'dividas', await paginaPessoa(bd, id, sufixo, marcas));
      }
      case '/imagem': {
        const quem = url.searchParams.get('pessoa');
        const id = quem === null ? (await dividaDaRef(bd, lerRef(url.searchParams.get('divida'))))?.id : await acharPessoa(bd, quem);
        const conteudo = id ? await (quem === null ? imagemDaDivida(bd, id) : imagemDaPessoa(bd, id)) : null;
        if (!conteudo) return ir(resposta, '/dividas');
        const voltar = quem === null ? `/divida${url.search.replace('divida=', 'id=')}` : `/pessoa?nome=${encodeURIComponent(quem)}`;
        return mostrar('Imagem', 'dividas', paginaImagem(conteudo, voltar), false);
      }
      case '/graficos':
        return mostrar('Gráficos', 'graficos', escondidos ? graficosTapados(aqui) : await paginaGraficos(bd, lerPeriodo(url.searchParams), antiga));
      case '/historico':
        return mostrar('Histórico', 'historico', await paginaHistorico(bd, lerFiltro(url.searchParams), sufixo, antiga, marcas), false);
      case '/csv/carteira':
      case '/csv/dividas':
      case '/csv/historico': {
        const tabela = url.pathname.slice('/csv/'.length) as Tabela;
        const ficheiro = nome.replace('carteira-', `${tabela}-`).replace('.copia', '.csv');
        resposta.setHeader('Content-Disposition', `attachment; filename="${ficheiro}"`);
        return enviar(resposta, 200, await exportarCsv(bd, tabela), 'text/csv');
      }
      default:
        return enviar(resposta, 404, moldura('Não existe', html`<h1>Esta página não existe</h1><p><a href="/">Voltar ao início</a></p>`));
    }
  }

  await new Promise<void>((certo, falhou) => servidor.once('error', falhou).listen(porta, '127.0.0.1', certo));
  const programa: Programa = {
    url: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/`,
    recetor,
    procura,
    // A rede tem primeiro a sua oportunidade.
    precisaDeBluetooth: () => !(par?.ligado && par.via === 'rede') && (Date.now() - abertoEm > VEZ_DA_REDE || (!!par && recetor.destino?.porta === 0)),
    fechar() {
      procura.fechar();
      recetor.fechar();
      servidor.close();
      servidor.closeAllConnections();
      aberta?.bd.fechar();
      vista?.dados.bd.fechar();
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
