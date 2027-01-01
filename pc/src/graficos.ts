/** A página dos gráficos, com os mesmos desenhos da app. */
import {
  PERIODOS,
  desenharFluxo,
  desenharSaldo,
  diaDe,
  formatarDia,
  formatarEuros,
  lerGraficos,
  type Bd,
  type Desenho,
  type FatiaCategoria,
  type Graficos,
  type Periodo,
  type QuemDeve,
} from 'nucleo';
import { Html, html } from './html';

const LARGURA = 470;
const ALTURA = 190;

export function lerPeriodo(url: URLSearchParams): Periodo {
  const tipo = PERIODOS.find((p) => p.id === url.get('periodo'))?.id ?? 'mes';
  const recuo = /^\d{1,3}$/.test(url.get('recuo') ?? '') ? Number(url.get('recuo')) : 0;
  return { tipo, recuo };
}

/** A aba da carteira por cima do bolso: os valores estão escondidos. */
export function carteiraFechada(texto: string, voltar: string): Html {
  return html`<a class="fechada" href="/mostrar?voltar=${encodeURIComponent(voltar)}" title="Mostrar os valores">
    <span>${texto}</span>
    <svg aria-hidden="true" width="160" height="62" viewBox="0 0 160 62">
      <path class="lingua" d="M0 12H10V22C36 22 42 62 80 62S124 22 150 22V12H160V0H0z" />
      <path class="ponto" d="M10 12C46 13 46 51 80 51S114 13 150 12" />
      <circle class="fecho" cx="80" cy="24" r="21" /><circle class="aro" cx="80" cy="24" r="15.5" />
      <path class="letra" d="M75.7 17.2h3.7a6.8 6.8 0 0 1 0 13.6h-3.7z" />
    </svg>
  </a>`;
}

/** A forma dos gráficos também diz quanto há: escondidos, não se desenham. */
export function graficosTapados(voltar: string): Html {
  return html`${carteiraFechada('Gráficos tapados', voltar)}
    <h1>Gráficos</h1>
    <p class="suave">Mostra os valores para veres os gráficos.</p>
    <p><a class="botao" href="/mostrar?voltar=${encodeURIComponent(voltar)}">Mostrar os valores</a></p>`;
}

export async function paginaGraficos(bd: Bd, periodo: Periodo, copia?: string): Promise<Html> {
  const g = await lerGraficos(bd, periodo, Date.now());
  const endereco = (caminho: string, mais: Record<string, string>) => `${caminho}?${new URLSearchParams({ ...mais, ...(copia && { copia }) })}`;
  const doPeriodo = ({ tipo, recuo }: Periodo) => endereco('/graficos', { periodo: tipo, recuo: String(recuo) });
  const seta = (ha: boolean, quanto: number, nome: string, desenho: string) => {
    const svg = html`<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24"><path d="${desenho}" /></svg>`;
    return ha
      ? html`<a class="seta" href="${doPeriodo({ ...periodo, recuo: periodo.recuo + quanto })}" aria-label="${nome}" title="${nome}">${svg}</a>`
      : html`<span class="seta">${svg}</span>`;
  };
  const { devemMe } = g;
  const quantas = devemMe.pessoas.length === 1 ? '1 pessoa' : `${devemMe.pessoas.length} pessoas`;
  return html`<div class="periodo">
      <div>
        <h1>${g.titulo} ${seta(g.haAntes, 1, 'Período anterior', 'M15 5l-7 7 7 7')}${seta(g.haDepois, -1, 'Período seguinte', 'M9 5l7 7-7 7')}</h1>
        <p class="total">${formatarEuros(g.gastos)}</p>
        ${g.comparacao && html`<p class="suave">${g.comparacao}</p>`}
      </div>
      <nav class="tipos">
        ${PERIODOS.map(({ id, nome }) => html`<a href="${doPeriodo({ tipo: id, recuo: 0 })}" ${id === periodo.tipo && html`aria-current="page"`}>${nome}</a>`)}
      </nav>
    </div>
    <div class="graficos">
      ${cartao('Para onde foi', g.notaCategorias, g.categorias.length > 0 && paraOndeFoi(g.categorias, (nome) => endereco('/historico', { texto: nome, tipo: 'gasto' })))}
      ${cartao('Entrou e saiu', g.notaFluxo, g.fluxo.some((m) => m.entrou || m.saiu) && entrouESaiu(g))}
      ${cartao('Dinheiro na carteira', g.notaSaldo, g.saldo.pontos.some((p) => p.valor) && dinheiroNaCarteira(g))}
      ${cartao('Quem te deve', devemMe.total ? `${formatarEuros(devemMe.total)} ao todo, de ${quantas}` : 'Ninguém te deve nada', devemMe.total > 0 && quemTeDeve(devemMe))}
    </div>`;
}

const cartao = (titulo: string, nota: string, conteudo: Html | false) =>
  html`<section class="grafico"><h2>${titulo}</h2><p class="suave">${nota}</p>${conteudo}</section>`;

const parte = (valor: number, maior: number) => `width:${Math.max((valor / maior) * 100, 1).toFixed(1)}%`;

function paraOndeFoi(fatias: FatiaCategoria[], endereco: (nome: string) => string): Html {
  const maior = Math.max(...fatias.map((f) => f.valor));
  return html`${fatias.map(
    (f) => html`<a class="fatia" href="${endereco(f.nome)}" title="Ver estes gastos no histórico">
      ${desenhoDaCategoria(f.desenho)}
      <span><span>${f.nome} <strong>${formatarEuros(f.valor)}</strong></span><i class="${f.categoria ? '' : 'sem'}" style="${parte(f.valor, maior)}"></i></span>
    </a>`,
  )}`;
}

export const desenhoDaCategoria = (desenho: string) =>
  html`<svg class="categoria" aria-hidden="true" width="21" height="21" viewBox="0 0 24 24"><path d="${desenho}" /></svg>`;

const quemTeDeve = ({ pessoas }: QuemDeve) =>
  html`${pessoas.map(
    ({ nome, valor }) => html`<div class="deve"><span>${nome}</span><span><i style="${parte(valor, pessoas[0]!.valor)}"></i></span><strong>${formatarEuros(valor)}</strong></div>`,
  )}`;

function entrouESaiu({ fluxo, entrou, saiu }: Graficos): Html {
  const d = desenharFluxo(fluxo, LARGURA, ALTURA);
  const meses = fluxo.map((m) => `${m.mes}: entrou ${formatarEuros(m.entrou)}, saiu ${formatarEuros(m.saiu)}`);
  return html`${desenhar(
      d,
      meses.join('; '),
      html`<path class="entrou" d="${d.entrou}" /><path class="saiu" d="${d.saiu}" />
        ${meses.map((m, i) => html`<rect class="zona" x="${(d.x0 + d.passo * i).toFixed(1)}" y="0" width="${d.passo.toFixed(1)}" height="${ALTURA}" rx="8"><title>${m}</title></rect>`)}`,
      fluxo.length === 6 ? 5 : -1,
    )}
    <p class="legenda"><span><i class="entrou"></i>Entrou <strong>${formatarEuros(entrou)}</strong></span><span><i class="saiu"></i>Saiu <strong>${formatarEuros(saiu)}</strong></span></p>`;
}

function dinheiroNaCarteira(g: Graficos): Html {
  const d = desenharSaldo(g, LARGURA, ALTURA);
  return desenhar(
    d,
    g.notaSaldo,
    html`<path class="area" d="${d.area}" /><path class="saldo" d="${d.linha}" /><circle class="fim" cx="${d.fim.x}" cy="${d.fim.y}" r="5" />
      ${d.zonas.map((z) => html`<rect class="zona" x="${z.x}" y="0" width="${Math.max(z.largura, 3)}" height="${d.base}"><title>${formatarDia(diaDe(z.data))}: ${formatarEuros(z.valor)}</title></rect>`)}`,
  );
}

/** As linhas da escala, os números e os meses ou dias à volta de um desenho. */
function desenhar(d: Desenho, descricao: string, conteudo: Html, forte = -1): Html {
  return html`<svg class="desenho" role="img" aria-label="${descricao}" viewBox="0 0 ${d.largura} ${d.altura}">
    ${d.escala.map(({ y, texto }) => html`<line x1="${d.x0}" x2="${d.largura}" y1="${y}" y2="${y}" /><text x="${d.x0 - 7}" y="${y + 4}" text-anchor="end">${texto}</text>`)}
    ${d.rotulos.map(({ x, texto }, i) => html`<text class="${i === forte ? 'forte' : ''}" x="${x}" y="${d.altura - 4}" text-anchor="middle">${texto}</text>`)}
    ${conteudo}
  </svg>`;
}
