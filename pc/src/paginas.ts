import QRCode from 'qrcode';
import {
  CONTA_INICIAL,
  DENOMINACOES,
  eNota,
  NOTA_500,
  categoriaDoItem,
  chaveDoNome,
  contaDoItem,
  diaDe,
  esconder,
  escreverQr,
  filtrarHistorico,
  formatarData,
  formatarDia,
  formatarDataHora,
  formatarDiferenca,
  formatarEuros,
  formatarHora,
  lerCarteira,
  lerContas,
  lerDividas,
  lerHistorico,
  lerMostrar500,
  lerPessoa,
  lerPessoas,
  lerRegistos,
  lerTotaisDividas,
  nomeDenominacao,
  nomeDoRegisto,
  resumir,
  saldo,
  tituloDoItem,
  valorDoItem,
  type Bd,
  type Destino,
  type Divida,
  type Filtro,
  type FiltroTipo,
  type Sentido,
} from 'nucleo';
import { nome } from '../../app/nome.json';
import { SENHA_MINIMA, dataDaCopia, eAutomatica } from './cofre';
import { Html, html } from './html';
import { listaDeContas } from './contas';
import { carteiraFechada } from './graficos';
import { aEspera, enderecoDo } from './pecas';
import type { Via } from './recetor';
import type { Placa } from './rede';
import type { Marcas } from './vista';

export type Separador = 'inicio' | 'registar' | 'contas' | 'dividas' | 'graficos' | 'historico' | 'copias' | 'ligar';

const SEPARADORES: [Separador, string][] = [
  ['inicio', 'Início'],
  ['registar', 'Registar'],
  ['contas', 'Contas'],
  ['dividas', 'Dívidas'],
  ['graficos', 'Gráficos'],
  ['historico', 'Histórico'],
  ['copias', 'Cópias'],
  ['ligar', 'Telemóvel'],
];

const SENTIDOS: Record<Sentido, string> = { devem_me: '↓ Devem-me', eu_devo: '↑ Eu devo' };

const SENTIDO_DA_PESSOA: Record<Sentido, string> = { devem_me: '↓ Deve-me', eu_devo: '↑ Eu devo' };

const TIPOS: Record<FiltroTipo, string> = {
  tudo: 'Tudo',
  gasto: 'Gastei',
  recebimento: 'Recebi',
  divida: 'Dívidas',
  recontagem: 'Recontagens',
  transferencia: 'Entre contas',
};

/** Os que não mostram uma cópia, por isso não dependem da que se está a ver. */
const SEM_COPIA: Separador[] = ['registar', 'ligar'];

export interface Cabecalho {
  atual: Separador;
  /** Só quando não se está a ver a mais recente. */
  copia?: string;
  /** A data do que se está a ver. */
  dados?: number;
  /** Muda quando há alguma coisa nova para mostrar. */
  estado: string;
  /** O conteúdo todo se atualiza sozinho. As que têm formulários só atualizam as partes marcadas. */
  vivo?: boolean;
  /** O último pedido feito ao telemóvel. */
  barra?: Html;
  escondidos: boolean;
  /** Esta página, para voltar a ela depois de mostrar ou esconder os valores. */
  voltar: string;
}

export function moldura(titulo: string, corpo: Html, { atual, copia, dados, estado, vivo, barra, escondidos, voltar = '/' }: Partial<Cabecalho> = {}): string {
  const sufixo = copia ? `?copia=${encodeURIComponent(copia)}` : '';
  const pagina = html`<!doctype html>
    <html lang="pt-PT">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${titulo} · ${nome}</title>
        <link rel="stylesheet" href="/estilo.css" />
        <script src="/cliente.js" defer></script>
      </head>
      <body>
        ${atual &&
        html`<header data-estado="${estado}" data-escondidos="${escondidos ? 'sim' : 'nao'}">
          <div>
            <strong>${nome}</strong>
            <nav>
              ${SEPARADORES.map(
                ([id, texto]) =>
                  html`<a href="/${id}${SEM_COPIA.includes(id) ? '' : sufixo}" ${id === atual && new Html('aria-current="page"')}>${texto}</a>`,
              )}
            </nav>
            <small id="dados" class="suave" data-vivo>${dados !== undefined && `Dados de ${formatarDataHora(dados)}`}</small>
            ${olho(!!escondidos, voltar)}
          </div>
        </header>`}
        <main id="principal" ${vivo && 'data-vivo'}>
          ${copia &&
          html`<p class="aviso">Estás a ver a cópia de ${formatarDataHora(dataDaCopia(copia))}. <a href="/${atual}">Ver a mais recente</a></p>`}
          ${corpo}
        </main>
        ${barra}
      </body>
    </html>`.texto;
  // Aqui apanha tudo o que se mostra, para nenhuma página se esquecer.
  return escondidos ? esconder(pagina) : pagina;
}

/** Fica riscado quando os valores estão escondidos. */
function olho(escondidos: boolean, voltar: string): Html {
  const desenho = html`<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
    <path d="M2 12c2.5-4.5 6-6.5 10-6.5s7.5 2 10 6.5c-2.5 4.5-6 6.5-10 6.5S4.5 16.5 2 12z" /><circle cx="12" cy="12" r="3" />
    ${escondidos && html`<path d="M4 20 20 4" />`}
  </svg>`;
  if (escondidos) {
    return html`<a class="botao olho" href="/mostrar?voltar=${encodeURIComponent(voltar)}" aria-label="Mostrar os valores" title="Mostrar os valores">${desenho}</a>`;
  }
  return html`<form method="post" action="/esconder">
    <input type="hidden" name="voltar" value="${voltar}" />
    <button class="olho" aria-label="Esconder os valores" title="Esconder os valores">${desenho}</button>
  </form>`;
}

/** Como a impressão digital na app: quem está a ver a página não os mostra só por carregar no olho. */
export function paginaMostrar(voltar: string, erro?: string): Html {
  return html`<form class="entrada" method="post" action="/mostrar">
    <h1>Mostrar os valores</h1>
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <input type="hidden" name="voltar" value="${voltar}" />
    <label>Palavra-passe das cópias <input type="password" name="senha" required autofocus autocomplete="current-password" /></label>
    <p class="botoes"><button class="principal">Mostrar</button> <a class="botao" href="${voltar}">Cancelar</a></p>
  </form>`;
}

export function paginaEntrada(modo: 'criar' | 'entrar', pasta: string, erro?: string): string {
  const criar = modo === 'criar';
  return moldura(
    criar ? 'Criar palavra-passe' : 'Entrar',
    html`<form class="entrada" method="post" action="/entrar">
      <h1>${criar ? 'Cria uma palavra-passe' : 'Palavra-passe das cópias'}</h1>
      ${criar &&
      html`<p>Cifra as cópias guardadas neste computador, em ${pasta}. Usa pelo menos ${SENHA_MINIMA} caracteres; três ou quatro palavras servem bem.</p>
        <p><strong>Se a esqueceres, ninguém consegue abrir estas cópias.</strong> Os dados do telemóvel não são afetados.</p>`}
      ${erro && html`<p class="erro" role="alert">${erro}</p>`}
      <label>Palavra-passe <input type="password" name="senha" required autofocus autocomplete="${criar ? 'new-password' : 'current-password'}" /></label>
      ${criar && html`<label>Repete a palavra-passe <input type="password" name="repetida" required autocomplete="new-password" /></label>`}
      <button class="principal">${criar ? 'Criar' : 'Abrir'}</button>
    </form>`,
  );
}

export interface EstadoLigacao {
  destino: Destino | null;
  /** Se já há um telemóvel emparelhado, e se ele sabe onde está o computador. */
  emparelhado: 'nao' | 'sim' | 'mudou';
  /** Por onde, se estiver ligado agora. */
  ligado: Via | false;
  placas: Placa[];
  problema: string | null;
  ultima: string | null;
  /** A cópia que vai para o telemóvel, se ele a pedir. */
  paraRepor: string | null;
}

export async function paginaLigar(e: EstadoLigacao): Promise<Html> {
  const qr = e.destino && e.emparelhado !== 'sim' && new Html(await QRCode.toString(escreverQr(e.destino), { type: 'svg', margin: 2 }));
  return html`<h1>Telemóvel</h1>
      ${
        e.emparelhado === 'sim'
          ? html`<p class="${e.ligado ? 'devem_me' : 'suave'}">${{ rede: 'Emparelhado e ligado pela rede.', bluetooth: 'Emparelhado e ligado por Bluetooth.', nao: 'Emparelhado. Liga-se sozinho quando abrires a app.' }[e.ligado || 'nao']}</p>`
          : e.emparelhado === 'mudou'
            ? html`<p class="erro">O endereço deste computador mudou, e o telemóvel não o encontra. Lê o QR outra vez.</p>`
            : html`<p class="suave">Lê este QR uma vez. A partir daí ligam-se sozinhos.</p>`
      }
      ${e.ultima && html`<p class="aviso">${e.ultima}</p>`} ${e.problema && html`<p class="erro">${e.problema}</p>`}
      <div class="ligar">
        ${qr && html`<div class="qr" style="flex:none">${qr}</div>`}
        <div>
          ${qr &&
          html`<h2 style="margin-top:0">Emparelhar</h2>
            <p>Na app: <strong>Definições</strong> → <strong>Computador</strong> → <strong>Emparelhar</strong>, e aponta a câmara ao QR.</p>`}
          <h2>Repor no telemóvel</h2>
          <p>
            Na app: <strong>Definições</strong> → <strong>Cópias de segurança</strong> → <strong>Repor do computador</strong>.
            ${e.paraRepor
              ? html`Vai a cópia de <strong>${formatarDataHora(dataDaCopia(e.paraRepor))}</strong>. <a href="/copias">Escolher outra</a>`
              : 'Ainda não há cópias para repor.'}
          </p>
        </div>
      </div>
      <h2>O telemóvel não chega ao computador?</h2>
      <ul>
        <li>Pela rede, têm de estar os dois na mesma. As redes de convidados costumam separar os aparelhos.</li>
        <li>Sem rede, ligam-se por Bluetooth: tem de estar ligado nos dois, e perto um do outro. É mais lento.</li>
        <li>Desliga a VPN, no telemóvel e no computador.</li>
        <li>Se o Windows perguntar, deixa o ${nome} receber ligações nesta rede.</li>
        <li>Escolhe abaixo a placa que está ligada ao Wi-Fi ou ao router.</li>
      </ul>
      <form method="post" action="/placa">
        <label>
          Placa de rede
          <select name="endereco" data-enviar>
            ${!e.placas.some((p) => p.endereco === e.destino?.endereco) && html`<option value="">Escolhe uma placa</option>`}
            ${e.placas.map(
              (p) => html`<option value="${p.endereco}" ${p.endereco === e.destino?.endereco && 'selected'}>${p.nome} (${p.endereco})</option>`,
            )}
          </select>
        </label>
      </form>
      ${
        e.emparelhado !== 'nao' &&
        html`<h2>Mudaste de telemóvel ou reinstalaste a app?</h2>
          <p>Desemparelha para voltares a ver o QR. O telemóvel de agora deixa de se ligar; as cópias e os registos à espera ficam.</p>
          <form method="post" action="/desemparelhar"><button>Desemparelhar e mostrar o QR</button></form>`
      }`;
}

/** Com a organização do ecrã inicial da app. Sem `marcas`, é uma cópia antiga: só para ver. */
export async function paginaInicio(bd: Bd, sufixo: string, escondidos: boolean, marcas?: Marcas): Promise<Html> {
  const [quantidades, contas, totais] = await Promise.all([lerCarteira(bd), lerContas(bd), lerTotaisDividas(bd)]);
  const { total, moedas } = resumir(quantidades);
  const quantas = (n: number, uma: string, varias: string) => `${n} ${n === 1 ? uma : varias}`;
  const cartao = (endereco: string, titulo: Html | string, valor: number) =>
    html`<a class="cartao" href="${endereco}${sufixo}"><span>${titulo}</span><strong>${formatarEuros(valor)}</strong></a>`;
  const vistas = DENOMINACOES.filter((d) => eNota(d) && quantidades[d]);
  const moedasJuntas = new Html(MOEDAS_JUNTAS);
  // As notas que há e quantas são também dizem quanto há: escondidas, a carteira fecha-se.
  return html`${escondidos && carteiraFechada('Carteira fechada', `/inicio${sufixo}`)}
    ${!escondidos && vistas.length > 0 &&
    html`<div class="notas">
      ${vistas.map(
        (d, i) => html`<a class="n${d}" style="--r:${INCLINACOES[i % INCLINACOES.length]}" href="/carteira${sufixo}">
          <strong>${d / 100} €</strong><span>${quantas(quantidades[d] ?? 0, 'nota', 'notas')}</span>
        </a>`,
      )}
    </div>`}
    <div class="lado">
      <section>
        <a class="principio" href="/carteira${sufixo}">
          <h1>Na carteira</h1>
          <p class="total">${formatarEuros(total)}</p>
        </a>
        <a class="moedas" href="/carteira${sufixo}">${moedasJuntas} ${escondidos ? 'Moedas' : quantas(moedas.quantidade, 'moeda', 'moedas')} <strong>${formatarEuros(moedas.valor)}</strong></a>
        ${marcas &&
        html`<p class="botoes acoes" style="margin-top:32px">
          <a class="botao principal" href="/registar?tipo=gasto">Gastei</a>
          <a class="botao principal" href="/registar?tipo=recebimento">Recebi</a>
          <a class="botao principal" href="/registar?tipo=divida">Dívida</a>
        </p>`}
      </section>
      <section>
        ${contas.length > 1 && html`<h2 class="primeiro">Contas</h2>${listaDeContas(contas, sufixo, marcas)}`}
        <h2 class="${contas.length > 1 ? '' : 'primeiro'}">Dívidas</h2>
        <div class="cartoes">
          ${(['devem_me', 'eu_devo'] as const).map((s) => cartao('/dividas', html`<span class="${s}">${SENTIDOS[s]}</span>`, totais[s]))}
        </div>
      </section>
    </div>`;
}

const INCLINACOES = ['-1.6deg', '1.1deg', '-0.7deg', '1.5deg'];

/** Um punhado de moedas. Só enfeita. */
const MOEDAS_JUNTAS = `<svg aria-hidden="true" width="160" height="57" viewBox="0 0 118 42"><g stroke="var(--fundo)" stroke-width="2"><circle cx="21" cy="21" r="21" fill="#C3C9CC"/><circle cx="50" cy="22.5" r="18.5" fill="#E2B84B"/><circle cx="76" cy="22" r="19" fill="#E2B84B"/><circle cx="100" cy="24" r="16.5" fill="#C27B48"/></g><circle cx="21" cy="21" r="13" fill="#E2B84B"/><circle cx="46" cy="22.5" r="9" fill="#D5DADC"/></svg>`;

/** As notas e moedas, uma a uma. */
export async function paginaCarteira(bd: Bd, sufixo: string, escondidos: boolean, marcas?: Marcas): Promise<Html> {
  const [quantidades, mostrar500] = await Promise.all([lerCarteira(bd), lerMostrar500(bd)]);
  // Escondidas, aparecem todas: só as que há já dizia alguma coisa.
  const visiveis = DENOMINACOES.filter((d) => quantidades[d] || (escondidos && (d !== NOTA_500 || mostrar500)));
  const quantas = (n: number | undefined) => (escondidos ? '•' : n);
  const { total, notas, moedas } = resumir(quantidades);
  return html`<h1>Na carteira</h1>
    <p class="total">${formatarEuros(total)}</p>
    ${marcas && html`<p class="botoes"><a class="botao" href="/recontar">Recontar</a></p>`}
    <table class="estreita">
      <thead><tr><th>Denominação</th><th class="num">Quantidade</th><th class="num">Valor</th></tr></thead>
      <tbody>
        ${visiveis.map(
          (d) => html`<tr><td>${nomeDenominacao(d)}</td><td class="num">${quantas(quantidades[d])}</td><td class="num">${formatarEuros(d * (quantidades[d] ?? 0))}</td></tr>`,
        )}
        <tr><td>Notas</td><td class="num">${quantas(notas.quantidade)}</td><td class="num"><strong>${formatarEuros(notas.valor)}</strong></td></tr>
        <tr><td>Moedas</td><td class="num">${quantas(moedas.quantidade)}</td><td class="num"><strong>${formatarEuros(moedas.valor)}</strong></td></tr>
      </tbody>
    </table>
    ${linkCsv('carteira', sufixo)}`;
}

export async function paginaDividas(bd: Bd, sufixo: string, marcas?: Marcas): Promise<Html> {
  const [dividas, totais] = await Promise.all([lerDividas(bd), lerTotaisDividas(bd)]);
  const pagas = dividas.filter((d) => d.falta === 0);
  const linhas = async (lista: Divida[]) => {
    if (lista.length === 0) return html`<p class="suave">Nenhuma.</p>`;
    return html`${await Promise.all(lista.map((d) => linhaDivida(bd, d, sufixo, marcas)))}`;
  };
  const coluna = async (sentido: Sentido) =>
    html`<section>
      <h2 class="${sentido}">${SENTIDOS[sentido]}: ${formatarEuros(totais[sentido])}</h2>
      ${await linhas(dividas.filter((d) => d.sentido === sentido && d.falta > 0))}
    </section>`;
  return html`<h1>Dívidas</h1>
    <p class="botoes">
      ${marcas && html`<a class="botao" href="/registar?tipo=divida">Nova dívida</a>`} <a class="botao" href="/pessoas${sufixo}">Pessoas</a>
    </p>
    <div class="lado">${await coluna('devem_me')} ${await coluna('eu_devo')}</div>
    ${pagas.length > 0 && html`<h2>Pagas</h2>${await linhas(pagas)}`} ${linkCsv('dividas', sufixo)}`;
}

/** `naPessoa`: na ficha dela, onde o nome já está no título. */
async function linhaDivida(bd: Bd, d: Divida, sufixo: string, marcas?: Marcas, naPessoa = false): Promise<Html> {
  const registos = await lerRegistos(bd, d.id);
  const criou = registos.find((r) => r.tipo === 'inicial')!.acaoId;
  const paga = d.falta === 0;
  const passou = !paga && !!d.dataLimite && d.dataLimite < diaDe(Date.now());
  const desde = `desde ${formatarData(d.criadaEm)}`;
  const nota = [naPessoa ? SENTIDO_DA_PESSOA[d.sentido] : d.descricao, desde, d.dataLimite && !passou && `até ${formatarDia(d.dataLimite)}`];
  const espera = registos.find((r) => marcas?.aEspera.has(r.acaoId));
  const id = encodeURIComponent(marcas?.ref(criou) ?? criou);
  return html`<a class="linha" href="/divida?id=${id}${sufixo.replace('?', '&')}">
    <span>
      ${naPessoa ? (d.descricao ?? 'Dívida') : d.pessoa} ${espera && aEspera(marcas, espera.acaoId)}<br /><small class="suave">${nota.filter(Boolean).join(' · ')}</small>
      ${passou && html`<br /><small class="erro">O prazo passou: ${formatarDia(d.dataLimite!)}</small>`}
    </span>
    <strong>${paga ? 'Paga' : formatarEuros(d.falta)}</strong>
  </a>`;
}

const enderecoDaPessoa = (nome: string, sufixo: string) => `/pessoa?nome=${encodeURIComponent(nome)}${sufixo.replace('?', '&')}`;
const situacaoDe = (final: number) =>
  final === 0 ? html`<span class="suave">Contas certas</span>` : html`<span class="${final > 0 ? 'devem_me' : 'eu_devo'}">${SENTIDO_DA_PESSOA[final > 0 ? 'devem_me' : 'eu_devo']}</span>`;

export async function paginaPessoas(bd: Bd, sufixo: string): Promise<Html> {
  const pessoas = await lerPessoas(bd);
  return html`<h1>Pessoas</h1>
    ${pessoas.length === 0 && html`<p class="suave">As pessoas aparecem aqui quando registares dívidas.</p>`}
    <div class="estreita">
      ${pessoas.map(
        (p) => html`<a class="linha" href="${enderecoDaPessoa(p.nome, sufixo)}">
          <span>${p.nome}<br /><small>${situacaoDe(p.saldo)}</small></span> <strong>${formatarEuros(Math.abs(p.saldo))}</strong>
        </a>`,
      )}
    </div>`;
}

/** Procura-se pelo nome, porque o número de uma pessoa ainda pode mudar até chegar ao telemóvel. */
export async function acharPessoa(bd: Bd, nome: string): Promise<number | null> {
  return (await lerPessoas(bd)).find((p) => chaveDoNome(p.nome) === chaveDoNome(nome))?.id ?? null;
}

export async function paginaPessoa(bd: Bd, id: number, sufixo: string, marcas?: Marcas): Promise<Html> {
  const { nome: quem, dividas, registos } = (await lerPessoa(bd, id))!;
  const final = saldo(dividas);
  const grupo = async (titulo: string, lista: Divida[]) =>
    lista.length > 0 && html`<h2>${titulo}</h2>${await Promise.all(lista.map((d) => linhaDivida(bd, d, sufixo, marcas, true)))}`;
  return html`<h1>${quem}</h1>
    <p>${situacaoDe(final)}</p>
    <p class="total">${formatarEuros(Math.abs(final))}</p>
    ${marcas &&
    html`<p class="botoes">
      <a class="botao" href="/registar?tipo=divida&pessoa=${encodeURIComponent(quem)}">Nova dívida</a>
      <a class="botao" href="/imagem?pessoa=${encodeURIComponent(quem)}">Enviar imagem</a>
    </p>`}
    <div class="lado">
      <section>
        ${await grupo('Por pagar', dividas.filter((d) => d.falta > 0))}
        ${await grupo('Pagas', dividas.filter((d) => d.falta === 0))}
      </section>
      <section>
        <h2>Histórico</h2>
        <table>
          <tbody>
            ${registos.map((r) => {
              const nome = html`${nomeDoRegisto(r)} · ${SENTIDO_DA_PESSOA[r.sentido].slice(2).toLowerCase()}`;
              return html`<tr>
                <td>
                  ${marcas ? html`<a href="${enderecoDo(marcas, r.acaoId)}">${nome}</a> ${aEspera(marcas, r.acaoId)}` : nome}<br />
                  <small class="suave">${[!r.juros && r.motivo, formatarDataHora(r.data)].filter(Boolean).join(' · ')}</small>
                </td>
                <td class="num">${r.tipo === 'pagamento' ? '−' : '+'}${formatarEuros(r.valor)}</td>
              </tr>`;
            })}
          </tbody>
        </table>
      </section>
    </div>`;
}

export function lerFiltro(p: URLSearchParams): Filtro {
  const tipo = p.get('tipo') ?? '';
  return {
    texto: p.get('texto') ?? '',
    tipo: tipo in TIPOS ? (tipo as FiltroTipo) : 'tudo',
    pessoaId: Number(p.get('pessoa')) || null,
    contaId: Number(p.get('conta')) || null,
  };
}

export async function paginaHistorico(bd: Bd, filtro: Filtro, sufixo: string, copia?: string, marcas?: Marcas): Promise<Html> {
  const [todos, pessoas, contas] = await Promise.all([lerHistorico(bd), lerPessoas(bd), lerContas(bd)]);
  const itens = filtrarHistorico(todos, filtro);
  const filtrado = chaveDoNome(filtro.texto) !== '' || filtro.tipo !== 'tudo' || filtro.pessoaId !== null || !!filtro.contaId;
  let dia = '';
  return html`<h1>Histórico</h1>
    <form class="filtros" action="/historico">
      ${copia && html`<input type="hidden" name="copia" value="${copia}" />`}
      <label>Procurar <input type="search" name="texto" value="${filtro.texto}" placeholder="café, Pai, 3,40…" /></label>
      <label>
        Tipo
        <select name="tipo" data-enviar>
          ${Object.entries(TIPOS).map(([id, t]) => html`<option value="${id}" ${id === filtro.tipo && 'selected'}>${t}</option>`)}
        </select>
      </label>
      <label>
        Pessoa
        <select name="pessoa" data-enviar>
          <option value="">Todas</option>
          ${pessoas.map((p) => html`<option value="${p.id}" ${p.id === filtro.pessoaId && 'selected'}>${p.nome}</option>`)}
        </select>
      </label>
      ${contas.length > 1 &&
      html`<label>
        Conta
        <select name="conta" data-enviar>
          <option value="">Todas</option>
          ${contas.map((c) => html`<option value="${c.id}" ${c.id === filtro.contaId && 'selected'}>${c.nome}</option>`)}
        </select>
      </label>`}
      <button>Procurar</button>
      ${filtrado && html`<a class="botao" href="/historico${sufixo}">Limpar</a>`}
    </form>
    <div id="historico" ${!copia && 'data-vivo'}>
    <p class="suave">${itens.length === 1 ? '1 registo' : `${itens.length} registos`}${filtrado && ` de ${todos.length}`}</p>
    <div class="rolar">
      <table>
        <thead><tr><th>Data</th><th>Hora</th><th>Registo</th><th class="num">Valor</th><th class="num">Carteira</th></tr></thead>
        <tbody>
          ${itens.map((i) => {
            const novoDia = diaDe(i.data) !== dia;
            dia = diaDe(i.data);
            const nota = [categoriaDoItem(i), i.divida?.descricao, i.descricao, !!i.divida?.juros && `juros ${formatarEuros(i.divida.juros)}`, i.conta.id !== CONTA_INICIAL && contaDoItem(i)];
            return html`<tr>
              <td class="junto">${novoDia && formatarData(i.data)}</td>
              <td class="junto">${formatarHora(i.data)}</td>
              <td>${marcas ? html`<a href="${enderecoDo(marcas, i.id)}">${tituloDoItem(i)}</a> ${aEspera(marcas, i.id)}` : tituloDoItem(i)}<br /><small class="suave">${nota.filter(Boolean).join(' · ')}</small></td>
              <td class="num">${(i.divida || i.transferencia) && formatarEuros(valorDoItem(i))}</td>
              <td class="num">${i.carteira !== null && formatarDiferenca(i.carteira)}</td>
            </tr>`;
          })}
        </tbody>
      </table>
    </div>
    </div>
    ${linkCsv('historico', sufixo)}`;
}

export function paginaCopias(copias: string[], pasta: string, aVer: string | undefined): Html {
  return html`<h1>Cópias</h1>
    <p class="suave">A última de cada dia guarda-se sozinha. Ficam cifradas com a tua palavra-passe, em ${pasta}.</p>
    <table>
      <tbody>
        ${copias.map(
          (c, i) => html`<tr>
            <td>${formatarDataHora(dataDaCopia(c))}${i === 0 && ' · a mais recente'}${eAutomatica(c) && ' · automática'}${c === aVer && ' · a ver'}</td>
            <td class="num"><a class="botao" href="/inicio${i === 0 ? '' : `?copia=${encodeURIComponent(c)}`}">Ver</a></td>
            <td class="num">
              <form method="post" action="/para-repor"><button name="copia" value="${c}">Repor no telemóvel</button></form>
            </td>
          </tr>`,
        )}
      </tbody>
    </table>`;
}

function linkCsv(tabela: string, sufixo: string): Html {
  return html`<p style="margin-top:24px"><a class="botao" href="/csv/${tabela}${sufixo}">Exportar CSV</a></p>
    <p class="suave"><small>O ficheiro CSV não vai cifrado.</small></p>`;
}
