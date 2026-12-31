import { DENOMINACOES, eNota, type Centimos, type Denominacao } from './dinheiro';
import type { Quantidades } from './carteira';

/**
 * O que a câmara vê, imagem a imagem, até se saber quanto dinheiro lá está.
 * O modelo engana-se numa imagem ou noutra; aqui junta-se o que ele diz em
 * várias seguidas, e comparam-se os tamanhos das moedas entre si.
 */

/** Uma coisa vista numa imagem. O centro e as medidas vão de 0 a 1. */
export interface Caixa {
  x: number;
  y: number;
  w: number;
  h: number;
  /** A certeza, de 0 a 1, de haver ali dinheiro. */
  ha: number;
  /** A probabilidade, de 0 a 1, de ser cada uma das `CLASSES`. */
  pontos: number[];
}

/** Uma nota ou moeda já reconhecida. */
export interface Peca {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  denominacao: Denominacao;
}

/** Uma fotografia que se corrigiu à mão, para a câmara aprender (treino/). */
export interface Exemplo {
  /** Os milissegundos em que foi tirada. */
  nome: string;
  /** O JPEG, em base64. */
  imagem: string;
  caixas: Omit<Peca, 'id'>[];
}

/** Pela ordem das saídas do modelo (treino/comum.py): da mais pequena para a maior. */
export const CLASSES: readonly Denominacao[] = [...DENOMINACOES].reverse();

/** Em milímetros. */
const DIAMETRO: Partial<Record<Denominacao, number>> = { 1: 16.25, 2: 18.75, 5: 21.25, 10: 19.75, 20: 22.25, 50: 24.25, 100: 23.25, 200: 25.75 };

/** A imagem tem 3 de largura por 4 de altura. */
const PROPORCAO = 3 / 4;

interface Seguida extends Caixa {
  id: number;
  /** Sobe quando se vê e desce quando não se vê, de 0 a 1. */
  presenca: number;
  /** O valor que se mostra. */
  denominacao: Denominacao;
  /** Em quantas imagens já se viu. */
  vezes: number;
  /** Há quantas imagens seguidas outro valor ganha com clareza. */
  contra: number;
}

export interface Seguidas {
  proximo: number;
  lista: Seguida[];
}

export const NADA: Seguidas = { proximo: 1, lista: [] };

const SOBE = 0.25;
const DESCE = 0.2;
/** Quanto conta, no mínimo, a imagem nova na opinião sobre uma peça. Nas primeiras contam todas o mesmo. */
const NOVIDADE = 0.15;
/** Nas primeiras imagens o valor ainda se está a formar, e muda à vontade. */
const A_FORMAR = 6;
/** Depois só muda se outro valor ganhar por esta diferença, tantas imagens seguidas. Assim o total não anda a saltar. */
const VANTAGEM = 0.7;
const SEGUIDAS = 6;

/** Junta o que se vê agora ao que se tem visto. */
export function acompanhar({ proximo, lista }: Seguidas, caixas: readonly Caixa[]): Seguidas {
  const pares = lista
    .flatMap((s) => caixas.map((c) => ({ s, c, longe: distancia(s, c) })))
    .filter((p) => p.longe < 0.6)
    .sort((a, b) => a.longe - b.longe);
  const nova = new Map<Seguida, Caixa>();
  const usadas = new Set<Caixa>();
  for (const { s, c } of pares) {
    if (nova.has(s) || usadas.has(c)) continue;
    nova.set(s, c);
    usadas.add(c);
  }
  const continuam = lista.flatMap((s): Seguida[] => {
    const c = nova.get(s);
    if (!c) return s.presenca > DESCE ? [{ ...s, presenca: s.presenca - DESCE }] : [];
    const meio = (a: number, b: number) => a + (b - a) * 0.6;
    const peso = Math.max(NOVIDADE, 1 / (s.vezes + 1));
    return [
      {
        id: s.id,
        x: meio(s.x, c.x),
        y: meio(s.y, c.y),
        w: meio(s.w, c.w),
        h: meio(s.h, c.h),
        ha: s.ha + (c.ha - s.ha) * peso,
        pontos: s.pontos.map((p, i) => p + ((c.pontos[i] ?? 0) - p) * peso),
        presenca: Math.min(1, s.presenca + SOBE),
        denominacao: s.denominacao,
        vezes: s.vezes + 1,
        contra: s.contra,
      },
    ];
  });
  const chegaram = caixas.filter((c) => !usadas.has(c)).map((c, i) => ({ ...c, id: proximo + i, presenca: SOBE, denominacao: melhorDe(c.pontos), vezes: 1, contra: 0 }));
  return { proximo: proximo + chegaram.length, lista: decidir([...continuam, ...chegaram]) };
}

/** Atualiza o valor de cada peça, sem o deixar andar a trocar por dúvidas. */
function decidir(lista: Seguida[]): Seguida[] {
  const contam = lista.filter(conta);
  const opinioes = new Map(avaliar(contam).map((o, i) => [contam[i]!, o]));
  return lista.map((s) => {
    const o = opinioes.get(s);
    if (!o) return s;
    if (s.vezes <= A_FORMAR) return { ...s, denominacao: o.denominacao };
    if (o.notaDe(o.denominacao) - o.notaDe(s.denominacao) < VANTAGEM) return { ...s, contra: 0 };
    return s.contra + 1 < SEGUIDAS ? { ...s, contra: s.contra + 1 } : { ...s, denominacao: o.denominacao, contra: 0 };
  });
}

const conta = (s: Seguida) => s.presenca >= 0.5 && temCerteza(s);

/** Distância entre os centros, comparada com o tamanho. Uma moeda e uma nota nunca são a mesma. */
function distancia(a: Caixa, b: Caixa): number {
  const lado = Math.min(Math.max(a.w * PROPORCAO, a.h), Math.max(b.w * PROPORCAO, b.h));
  const razao = Math.max(a.h, a.w * PROPORCAO) / Math.max(b.h, b.w * PROPORCAO);
  if (razao > 1.7 || razao < 1 / 1.7) return Infinity;
  return Math.hypot((a.x - b.x) * PROPORCAO, a.y - b.y) / lado;
}

/** O modelo diz também o que lhe parece pouco provável, para não se perder de uma imagem para a outra. */
const CERTEZA = 0.4;
export function temCerteza({ ha }: Caixa): boolean {
  return ha >= CERTEZA;
}

/** O que está mesmo na imagem: o que só apareceu de passagem não conta. */
export function pecasDe({ lista }: Seguidas): Peca[] {
  return lista.filter(conta).map(paraPeca);
}

/** O que está na última imagem, com o valor que já se mostrava: ao parar, o total não muda. */
export function pecasEm({ lista }: Seguidas, caixas: readonly Caixa[]): Peca[] {
  return lista.filter((s) => temCerteza(s) && caixas.some((c) => Math.hypot(c.x - s.x, c.y - s.y) < 0.06)).map(paraPeca);
}

const paraPeca = ({ id, x, y, w, h, denominacao }: Seguida): Peca => ({ id, x, y, w, h, denominacao });

/** Decide o que é cada coisa vista numa só imagem. */
export function reconhecer(vistas: readonly SemHa[]): Peca[] {
  return avaliar(vistas).map(({ denominacao }, i) => {
    const { x, y, w, h } = vistas[i]!;
    return { id: 0, x, y, w, h, denominacao };
  });
}

interface Opiniao {
  denominacao: Denominacao;
  /** Quanto se acredita em cada valor: quanto maior, melhor. */
  notaDe: (d: Denominacao) => number;
}

/** O que parece ser cada coisa, com a ajuda dos tamanhos das moedas. */
function avaliar(vistas: readonly SemHa[]): Opiniao[] {
  const sozinhas = vistas.map((v) => melhorDe(v.pontos));
  const moedas = vistas.filter((_, i) => !eNota(sozinhas[i]!));
  const medida = moedas.length > 1 ? medir(moedas) : null;
  return vistas.map((v, i) => {
    const comTamanho = medida !== null && !eNota(sozinhas[i]!);
    return {
      denominacao: comTamanho ? melhorComTamanho(v, medida).denominacao : sozinhas[i]!,
      notaDe: (d) => notaDe(v, CLASSES.indexOf(d), comTamanho ? medida : null),
    };
  });
}

function melhorDe(pontos: readonly number[]): Denominacao {
  return CLASSES[pontos.indexOf(Math.max(...pontos))]!;
}

type SemHa = Omit<Caixa, 'ha'>;
const tamanho = ({ w, h }: SemHa) => Math.max(w * PROPORCAO, h);

/**
 * Quanto a pontuação desce por o tamanho não bater certo. Tem um limite, porque
 * uma moeda inclinada, meio tapada ou mais perto da câmara também existe.
 */
const FOLGA = 0.05;
const CASTIGO_MAXIMO = 3;
/** O limite sobe com cada moeda além destas: quantas mais há para comparar, mais o tamanho diz. */
const POUCAS = 3;

/** O que se sabe dos tamanhos numa imagem. */
interface Medida {
  /** O tamanho de um milímetro. */
  escala: number;
  castigo: number;
}

/** Sem medida, conta só o que o modelo diz. */
function notaDe(caixa: SemHa, i: number, medida: Medida | null): number {
  const diametro = DIAMETRO[CLASSES[i]!];
  const nota = Math.log((caixa.pontos[i] ?? 0) + 0.02);
  if (!medida || !diametro) return nota;
  const desvio = Math.log(tamanho(caixa) / (diametro * medida.escala)) / FOLGA;
  return nota - Math.min(medida.castigo, (desvio * desvio) / 2);
}

function melhorComTamanho(caixa: SemHa, medida: Medida): { denominacao: Denominacao; nota: number } {
  let melhor = { denominacao: CLASSES[0]!, nota: -Infinity };
  for (const [i, denominacao] of CLASSES.entries()) {
    if (!DIAMETRO[denominacao]) continue;
    const nota = notaDe(caixa, i, medida);
    if (nota > melhor.nota) melhor = { denominacao, nota };
  }
  return melhor;
}

/** A escala é a que faz mais sentido para as moedas todas. */
function medir(moedas: readonly SemHa[]): Medida {
  const castigo = CASTIGO_MAXIMO + Math.max(0, moedas.length - POUCAS);
  let melhor = { escala: 1, nota: -Infinity };
  for (const m of moedas) {
    for (const [i, denominacao] of CLASSES.entries()) {
      const diametro = DIAMETRO[denominacao];
      if (!diametro || (m.pontos[i] ?? 0) < 0.05) continue;
      const escala = tamanho(m) / diametro;
      const nota = moedas.reduce((soma, outra) => soma + melhorComTamanho(outra, { escala, castigo }).nota, 0);
      if (nota > melhor.nota) melhor = { escala, nota };
    }
  }
  return { escala: melhor.escala, castigo };
}

export function contarPecas(pecas: readonly { denominacao: Denominacao }[]): Quantidades {
  const quantidades: Quantidades = {};
  for (const { denominacao } of pecas) quantidades[denominacao] = (quantidades[denominacao] ?? 0) + 1;
  return quantidades;
}

/** O que se vê comparado com o que devia estar: o troco está certo, falta ou sobra. */
export function conferir(visto: Centimos, esperado: Centimos): { estado: 'certo' | 'falta' | 'sobra'; diferenca: Centimos } {
  const diferenca = Math.abs(visto - esperado);
  return { estado: visto === esperado ? 'certo' : visto < esperado ? 'falta' : 'sobra', diferenca };
}

/** Uma peça que a câmara não viu, posta à mão. O tamanho tira-se das outras, para servir de exemplo. */
export function porPeca(pecas: readonly Peca[], x: number, y: number, denominacao: Denominacao): Peca[] {
  const id = Math.max(0, ...pecas.map((p) => p.id)) + 1;
  const igual = pecas.find((p) => p.denominacao === denominacao);
  if (igual) return [...pecas, { ...igual, id, x, y }];
  const diametro = DIAMETRO[denominacao];
  const moeda = pecas.find((p) => DIAMETRO[p.denominacao]);
  const h = !diametro ? 0.25 : moeda ? (moeda.h * diametro) / DIAMETRO[moeda.denominacao]! : diametro / 250;
  return [...pecas, { id, x, y, h, w: diametro ? h / PROPORCAO : 0.6, denominacao }];
}
