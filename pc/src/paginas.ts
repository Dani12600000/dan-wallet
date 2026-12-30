import QRCode from 'qrcode';
import {
  CONTA_INICIAL,
  DENOMINACOES,
  chaveDoNome,
  contaDoItem,
  diaDe,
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
  lerPessoas,
  lerRegistos,
  lerTotaisDividas,
  nomeDenominacao,
  resumir,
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
import { aEspera, enderecoDo } from './formularios';
import type { Placa } from './rede';
import type { Marcas } from './vista';

export type Separador = 'carteira' | 'registar' | 'dividas' | 'historico' | 'copias' | 'ligar';

const SEPARADORES: [Separador, string][] = [
  ['carteira', 'Carteira'],
  ['registar', 'Registar'],
  ['dividas', 'Dívidas'],
  ['historico', 'Histórico'],
  ['copias', 'Cópias'],
  ['ligar', 'Telemóvel'],
];

const SENTIDOS: Record<Sentido, string> = { devem_me: '↓ Devem-me', eu_devo: '↑ Eu devo' };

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
}

export function moldura(titulo: string, corpo: Html, { atual, copia, dados, estado, vivo, barra }: Partial<Cabecalho> = {}): string {
  const sufixo = copia ? `?copia=${encodeURIComponent(copia)}` : '';
  return html`<!doctype html>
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
        html`<header data-estado="${estado}">
          <div>
            <strong>${nome}</strong>
            <nav>
              ${SEPARADORES.map(
                ([id, texto]) =>
                  html`<a href="/${id}${SEM_COPIA.includes(id) ? '' : sufixo}" ${id === atual && new Html('aria-current="page"')}>${texto}</a>`,
              )}
            </nav>
            <small id="dados" class="suave" data-vivo>${dados !== undefined && `Dados de ${formatarDataHora(dados)}`}</small>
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
  ligado: boolean;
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
          ? html`<p class="${e.ligado ? 'devem_me' : 'suave'}">${e.ligado ? 'Emparelhado e ligado.' : 'Emparelhado. Liga-se sozinho quando abrires a app na mesma rede.'}</p>`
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
        <li>Têm de estar os dois na mesma rede Wi-Fi. As redes de convidados costumam separar os aparelhos.</li>
        <li>Desliga a VPN, no telemóvel e no computador.</li>
        <li>Se o Windows perguntar, deixa o Node.js receber ligações nesta rede.</li>
        <li>Escolhe abaixo a placa que está ligada ao Wi-Fi ou ao router.</li>
      </ul>
      <form method="post" action="/placa">
        <label>
          Placa de rede
          <select name="endereco" data-enviar>
            ${!e.destino && html`<option value="">Escolhe uma placa</option>`}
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

/** Sem `marcas`, é uma cópia antiga: só para ver. */
export async function paginaCarteira(bd: Bd, sufixo: string, marcas?: Marcas): Promise<Html> {
  const [quantidades, contas, totais] = await Promise.all([lerCarteira(bd), lerContas(bd), lerTotaisDividas(bd)]);
  const { total, notas, moedas } = resumir(quantidades);
  return html`<h1>Na carteira</h1>
    <p class="total">${formatarEuros(total)}</p>
    <div class="lado">
      <section>
        <h2 style="margin-top:0">Notas e moedas</h2>
        <table>
          <thead><tr><th>Denominação</th><th class="num">Quantidade</th><th class="num">Valor</th></tr></thead>
          <tbody>
            ${DENOMINACOES.filter((d) => quantidades[d]).map(
              (d) => html`<tr><td>${nomeDenominacao(d)}</td><td class="num">${quantidades[d]}</td><td class="num">${formatarEuros(d * quantidades[d]!)}</td></tr>`,
            )}
            <tr><td>Notas</td><td class="num">${notas.quantidade}</td><td class="num"><strong>${formatarEuros(notas.valor)}</strong></td></tr>
            <tr><td>Moedas</td><td class="num">${moedas.quantidade}</td><td class="num"><strong>${formatarEuros(moedas.valor)}</strong></td></tr>
          </tbody>
        </table>
        ${marcas && html`<p><a class="botao" href="/recontar">Recontar</a></p>`}
      </section>
      <section>
        ${contas.length > 1 &&
        html`<h2 style="margin-top:0">Contas</h2>
          <table style="margin-bottom:28px">
            <tbody>
              ${contas.map(
                (c) => html`<tr><td>${c.nome}</td><td class="num"><strong class="${c.saldo < 0 && 'erro'}">${formatarEuros(c.saldo)}</strong></td></tr>`,
              )}
            </tbody>
          </table>`}
        <h2 style="margin-top:0">Dívidas</h2>
        <table>
          <tbody>
            ${(['devem_me', 'eu_devo'] as const).map(
              (s) => html`<tr><td class="${s}">${SENTIDOS[s]}</td><td class="num"><strong>${formatarEuros(totais[s])}</strong></td></tr>`,
            )}
          </tbody>
        </table>
      </section>
    </div>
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
    ${marcas && html`<p><a class="botao" href="/registar?tipo=divida">Nova dívida</a></p>`}
    <div class="lado">${await coluna('devem_me')} ${await coluna('eu_devo')}</div>
    ${pagas.length > 0 && html`<h2>Pagas</h2>${await linhas(pagas)}`} ${linkCsv('dividas', sufixo)}`;
}

async function linhaDivida(bd: Bd, d: Divida, sufixo: string, marcas?: Marcas): Promise<Html> {
  const registos = await lerRegistos(bd, d.id);
  const criou = registos.find((r) => r.tipo === 'inicial')!.acaoId;
  const nota = [d.descricao, `desde ${formatarData(d.criadaEm)}`, d.dataLimite && `até ${formatarDia(d.dataLimite)}`];
  const espera = registos.find((r) => marcas?.aEspera.has(r.acaoId));
  const id = encodeURIComponent(marcas?.ref(criou) ?? criou);
  return html`<a class="linha" href="/divida?id=${id}${sufixo.replace('?', '&')}">
    <span>${d.pessoa} ${espera && aEspera(marcas, espera.acaoId)}<br /><small class="suave">${nota.filter(Boolean).join(' · ')}</small></span>
    <strong>${d.falta === 0 ? 'Paga' : formatarEuros(d.falta)}</strong>
  </a>`;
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
            const nota = [i.divida?.descricao, i.descricao, !!i.divida?.juros && `juros ${formatarEuros(i.divida.juros)}`, i.conta.id !== CONTA_INICIAL && contaDoItem(i)];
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
            <td class="num"><a class="botao" href="/carteira${i === 0 ? '' : `?copia=${encodeURIComponent(c)}`}">Ver</a></td>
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
