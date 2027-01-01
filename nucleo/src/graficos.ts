import { dadosDaCategoria, type Categoria } from './categorias';
import { diaDe } from './datas';
import { formatarEuros, type Centimos } from './dinheiro';
import type { ItemHistorico } from './historico';

export type TipoPeriodo = 'mes' | 'semestre' | 'ano';

/** `recuo` é quantos períodos se andou para trás: 0 é o de agora. */
export interface Periodo {
  tipo: TipoPeriodo;
  recuo: number;
}

export const PERIODOS: readonly { id: TipoPeriodo; nome: string }[] = [
  { id: 'mes', nome: 'Mês' },
  { id: 'semestre', nome: '6 meses' },
  { id: 'ano', nome: 'Ano' },
];

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DURACAO: Record<TipoPeriodo, number> = { mes: 1, semestre: 6, ano: 12 };

export interface FatiaCategoria {
  categoria: Categoria | null;
  nome: string;
  desenho: string;
  valor: Centimos;
}

export interface Fluxo {
  /** "dezembro" */
  mes: string;
  entrou: Centimos;
  saiu: Centimos;
}

export interface Graficos {
  /** "Em dezembro gastaste" */
  titulo: string;
  gastos: Centimos;
  /** "Menos 28,40 € do que em novembro", ou null se não houver com que comparar. */
  comparacao: string | null;
  /** Da maior para a menor, com o que não tem categoria no fim. */
  categorias: FatiaCategoria[];
  notaCategorias: string;
  fluxo: Fluxo[];
  /** O que entrou e saiu no período, que pode ser só o último mês do `fluxo`. */
  entrou: Centimos;
  saiu: Centimos;
  notaFluxo: string;
  /** O que havia na carteira no início do período e ao fim de cada dia em que mudou. */
  saldo: { inicio: number; fim: number; /** Até onde há dados: agora, se o período ainda não acabou. */ ate: number; pontos: { data: number; valor: Centimos }[] };
  notaSaldo: string;
  /** Se há um período mais antigo ou mais recente para ver. */
  haAntes: boolean;
  haDepois: boolean;
}

/** `itens` é o histórico todo, do mais recente para o mais antigo. */
export function calcularGraficos(itens: readonly ItemHistorico[], { tipo, recuo }: Periodo, agora: number): Graficos {
  const meses = DURACAO[tipo];
  const hoje = new Date(agora);
  // O mês (contado desde o ano 0) em que o período começa.
  const atual = hoje.getFullYear() * 12 + hoje.getMonth();
  const primeiro = (tipo === 'ano' ? hoje.getFullYear() * 12 : atual - meses + 1) - recuo * meses;
  const inicio = inicioDoMes(primeiro);
  const fim = inicioDoMes(primeiro + meses);
  const ate = Math.min(fim, agora + 1);
  const entre = (de: number, a: number) => itens.filter((i) => i.data >= de && i.data < a);
  const gastosDe = (lista: readonly ItemHistorico[]) => lista.filter((i) => i.tipo === 'gasto');

  const gastos = gastosDe(entre(inicio, ate));
  const total = soma(gastos);
  const maisAntigo = itens.at(-1)?.data ?? agora;

  const inicioAntes = inicioDoMes(primeiro - meses);
  // Um período a meio compara-se com o anterior até à mesma altura, e não com ele todo.
  const aMeio = ate < fim;
  const fimAntes = aMeio ? Math.min(mesmaAltura(agora, meses) + 1, inicio) : inicio;
  const haAntes = maisAntigo < inicio;
  // Se a carteira começou já o período anterior ia adiantado, a comparação enganava.
  const antes = soma(gastosDe(entre(inicioAntes, fimAntes)));
  const haComparacao = maisAntigo < inicioDoMes(primeiro - meses + 1) && (total > 0 || antes > 0);
  const comparacao = haComparacao ? comparar(total - antes, noPeriodo(tipo, primeiro - meses), aMeio) : null;

  const categorias = porCategoria(gastos);
  // No mês, os outros cinco servem de comparação.
  const primeiroDoFluxo = tipo === 'mes' ? primeiro - 5 : primeiro;
  const fluxo = Array.from({ length: tipo === 'ano' ? 12 : 6 }, (_, i) => {
    const mes = primeiroDoFluxo + i;
    const mudancas = entre(inicioDoMes(mes), inicioDoMes(mes + 1)).filter((x) => x.tipo !== 'recontagem' && x.carteira !== null);
    return {
      mes: MESES[mes % 12]!,
      entrou: mudancas.reduce((t, x) => t + Math.max(x.carteira!, 0), 0),
      saiu: mudancas.reduce((t, x) => t + Math.max(-x.carteira!, 0), 0),
    };
  });
  const doPeriodo = tipo === 'mes' ? fluxo.slice(-1) : fluxo;
  const entrou = doPeriodo.reduce((t, m) => t + m.entrou, 0);
  const saiu = doPeriodo.reduce((t, m) => t + m.saiu, 0);
  const ficou = entrou - saiu;
  const comDividas = entre(inicioDoMes(primeiroDoFluxo), fim).some((i) => i.divida && i.carteira !== null);

  const pontos = saldoAoLongo(itens, inicio, ate);
  const noFim = pontos.at(-1)!.valor;

  return {
    titulo: `${comMaiuscula(noPeriodo(tipo, primeiro))} gastaste`,
    gastos: total,
    comparacao,
    categorias,
    notaCategorias: notaDasCategorias(categorias, total),
    fluxo,
    entrou,
    saiu,
    notaFluxo:
      (entrou + saiu === 0 ? 'Não entrou nem saiu nada' : ficou < 0 ? `Saíram mais ${formatarEuros(-ficou)} do que entraram` : `${ficou === 100 ? 'Ficou' : 'Ficaram'} ${formatarEuros(ficou)}`) +
      ` ${noPeriodo(tipo, primeiro)}` +
      (comDividas ? '. Conta também o dinheiro das dívidas' : ''),
    saldo: { inicio, fim, ate, pontos },
    notaSaldo: aMeio ? `Agora tens ${formatarEuros(noFim)}` : `Acabaste com ${formatarEuros(noFim)}`,
    haAntes,
    haDepois: recuo > 0,
  };
}

const inicioDoMes = (mes: number) => new Date(Math.floor(mes / 12), mes % 12, 1).getTime();
const comMaiuscula = (t: string) => t[0]!.toUpperCase() + t.slice(1);
const soma = (lista: readonly ItemHistorico[]) => lista.reduce((t, i) => t - (i.carteira ?? 0), 0);

/** O mesmo dia e hora, `meses` antes. A 31 de março, um mês antes é o último de fevereiro. */
function mesmaAltura(agora: number, meses: number): number {
  const d = new Date(agora);
  const dia = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() - meses);
  d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return d.getTime();
}

/** "em dezembro", "de julho a dezembro", "em 2026". */
function noPeriodo(tipo: TipoPeriodo, primeiro: number): string {
  if (tipo === 'ano') return `em ${Math.floor(primeiro / 12)}`;
  if (tipo === 'mes') return `em ${MESES[primeiro % 12]}`;
  return `de ${MESES[primeiro % 12]} a ${MESES[(primeiro + 5) % 12]}`;
}

function comparar(diferenca: Centimos, antes: string, aMeio: boolean): string {
  const quando = `${antes}${aMeio ? ', por esta altura' : ''}`;
  if (diferenca === 0) return `O mesmo que ${quando}`;
  return `${diferenca < 0 ? 'Menos' : 'Mais'} ${formatarEuros(Math.abs(diferenca))} do que ${quando}`;
}

function porCategoria(gastos: readonly ItemHistorico[]): FatiaCategoria[] {
  const valores = new Map<Categoria | null, Centimos>();
  for (const g of gastos) valores.set(g.categoria, (valores.get(g.categoria) ?? 0) - (g.carteira ?? 0));
  return [...valores]
    .filter(([, valor]) => valor > 0)
    .map(([categoria, valor]) => ({ categoria, ...dadosDaCategoria(categoria), valor }))
    .sort((a, b) => Number(a.categoria === null) - Number(b.categoria === null) || b.valor - a.valor);
}

function notaDasCategorias([maior]: readonly FatiaCategoria[], total: Centimos): string {
  if (!maior) return 'Não gastaste nada';
  if (maior.categoria === null) return 'Escolhe a categoria ao gravar um gasto, ou abre-o no histórico';
  return `${maior.nome} levou ${Math.round((maior.valor / total) * 100)}% do que gastaste`;
}

function saldoAoLongo(itens: readonly ItemHistorico[], inicio: number, ate: number): { data: number; valor: Centimos }[] {
  let valor = 0;
  const pontos = [{ data: inicio, valor: 0 }];
  for (const i of [...itens].reverse()) {
    if (i.data >= ate || i.carteira === null) continue;
    valor += i.carteira;
    const ultimo = pontos.at(-1)!;
    if (i.data < inicio) ultimo.valor = valor;
    else if (pontos.length > 1 && diaDe(ultimo.data) === diaDe(i.data)) Object.assign(ultimo, { data: i.data, valor });
    else pontos.push({ data: i.data, valor });
  }
  return pontos;
}

/* ---------- Medidas dos desenhos, iguais na app e no computador ---------- */

export interface Desenho {
  largura: number;
  altura: number;
  /** As linhas da escala. */
  escala: { y: number; texto: string }[];
  /** Onde começa o desenho, à direita dos números da escala. */
  x0: number;
  base: number;
  rotulos: { x: number; texto: string }[];
}

const FUNDO = 22;
const TOPO = 10;

/** Até cinco linhas em números redondos, em euros. */
function prepararEscala(maximo: Centimos, largura: number, altura: number) {
  const euros = Math.max(maximo / 100, 1);
  const bruto = euros / 4;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const passo = Math.max([1, 2, 5, 10].find((n) => n * potencia >= bruto)! * potencia, 1);
  const valores = Array.from({ length: Math.floor(euros / passo) + 1 }, (_, i) => i * passo);
  const textos = valores.map((v) => (v >= 10_000 ? `${v / 1000} mil` : String(v)));
  const x0 = Math.max(...textos.map((t) => t.length)) * 7.5 + 10;
  const base = altura - FUNDO;
  const y = (v: Centimos) => arredondar(base - (v / 100 / Math.max(euros, passo)) * (base - TOPO));
  return { y, moldura: { largura, altura, x0, base, escala: valores.map((v, i) => ({ y: y(v * 100), texto: textos[i]! })) } };
}

const arredondar = (n: number) => Math.round(n * 10) / 10;

/** Doze não cabem com três letras. */
const mesCurto = (mes: string, quantos: number) => (quantos > 6 ? mes[0]!.toUpperCase() : mes.slice(0, 3));

/** `passo` é a largura de cada mês, a contar de `x0`. */
export function desenharFluxo(fluxo: readonly Fluxo[], largura: number, altura: number): Desenho & { entrou: string; saiu: string; passo: number } {
  const { y, moldura } = prepararEscala(Math.max(...fluxo.flatMap((m) => [m.entrou, m.saiu])), largura, altura);
  const { x0, base } = moldura;
  const passo = (largura - x0) / fluxo.length;
  const grossura = arredondar(Math.min(20, passo * 0.36));
  const coluna = (x: number, valor: Centimos) => {
    if (valor <= 0) return '';
    // O que é muito pequeno ainda se tem de ver.
    const alto = Math.max(base - y(valor), 2);
    const r = Math.min(4, alto, grossura / 2);
    return `M${arredondar(x)} ${base}v${arredondar(r - alto)}q0 ${-r} ${r} ${-r}h${arredondar(grossura - 2 * r)}q${r} 0 ${r} ${r}V${base}z`;
  };
  const centros = fluxo.map((_, i) => x0 + passo * (i + 0.5));
  return {
    ...moldura,
    passo,
    entrou: fluxo.map((m, i) => coluna(centros[i]! - grossura - 1, m.entrou)).join(''),
    saiu: fluxo.map((m, i) => coluna(centros[i]! + 1, m.saiu)).join(''),
    rotulos: fluxo.map((m, i) => ({ x: arredondar(centros[i]!), texto: mesCurto(m.mes, fluxo.length) })),
  };
}

/** Um bocado da linha, entre duas mudanças. */
export interface Zona {
  x: number;
  largura: number;
  y: number;
  data: number;
  valor: Centimos;
}

export function desenharSaldo(
  { saldo: { inicio, fim, ate, pontos } }: Pick<Graficos, 'saldo'>,
  largura: number,
  altura: number,
): Desenho & { linha: string; area: string; fim: { x: number; y: number }; zonas: Zona[] } {
  const { y, moldura } = prepararEscala(Math.max(...pontos.map((p) => p.valor)), largura, altura);
  const { x0, base } = moldura;
  const x = (data: number) => arredondar(x0 + 6 + ((data - inicio) / (fim - inicio)) * (largura - x0 - 14));
  let linha = `M${x(inicio)} ${y(pontos[0]!.valor)}`;
  for (const p of pontos.slice(1)) linha += `H${x(p.data)}V${y(p.valor)}`;
  linha += `H${x(ate)}`;
  const meses = new Date(fim).getFullYear() * 12 + new Date(fim).getMonth() - (new Date(inicio).getFullYear() * 12 + new Date(inicio).getMonth());
  const rotulos =
    meses === 1
      ? [1, 8, 15, 22, 29].flatMap((dia) => {
          const d = new Date(new Date(inicio).getFullYear(), new Date(inicio).getMonth(), dia).getTime();
          return d < fim ? [{ x: x(d), texto: String(dia) }] : [];
        })
      : Array.from({ length: meses }, (_, i) => {
          const d = new Date(new Date(inicio).getFullYear(), new Date(inicio).getMonth() + i, 15);
          return { x: x(d.getTime()), texto: mesCurto(MESES[d.getMonth()]!, meses) };
        });
  const zonas = pontos.map((p, i) => ({ x: x(p.data), largura: arredondar(x(pontos[i + 1]?.data ?? ate) - x(p.data)), y: y(p.valor), ...p }));
  return { ...moldura, rotulos, zonas, linha, area: `${linha}V${base}H${x(inicio)}z`, fim: { x: x(ate), y: y(pontos.at(-1)!.valor) } };
}
