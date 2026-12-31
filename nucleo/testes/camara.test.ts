import { describe, expect, it } from 'vitest';
import { CLASSES, NADA, acompanhar, conferir, contarPecas, pecasDe, pecasEm, reconhecer, type Caixa, type Denominacao } from '../src/index';

const DIAMETRO: Record<number, number> = { 1: 16.25, 2: 18.75, 5: 21.25, 10: 19.75, 20: 22.25, 50: 24.25, 100: 23.25, 200: 25.75 };

/** Uma moeda no tamanho verdadeiro. `outras` são as dúvidas do modelo. */
function moeda(d: Denominacao, x: number, y: number, certezas: Partial<Record<Denominacao, number>> = { [d]: 0.9 }, ha = 0.9): Caixa {
  const h = DIAMETRO[d]! / 200;
  return { x, y, w: (h * 4) / 3, h, ha, pontos: CLASSES.map((c) => certezas[c] ?? 0.01) };
}

const ver = (imagens: Caixa[][]) => pecasDe(imagens.reduce(acompanhar, NADA));
const repetir = <T>(n: number, valor: T): T[] => Array.from({ length: n }, () => valor);

describe('câmara', () => {
  it('só conta o que se vê em várias imagens seguidas', () => {
    const um = moeda(100, 0.3, 0.3);
    expect(ver([[um]])).toEqual([]);
    expect(contarPecas(ver(repetir(3, [um])))).toEqual({ 100: 1 });
    // Um reflexo numa imagem não conta, e uma falha numa imagem não a apaga.
    expect(contarPecas(ver([...repetir(4, [um]), [um, moeda(200, 0.7, 0.7)]]))).toEqual({ 100: 1 });
    expect(contarPecas(ver([...repetir(4, [um]), [], [um]]))).toEqual({ 100: 1 });
    expect(ver([...repetir(4, [um]), ...repetir(5, [])])).toEqual([]);
  });

  it('acompanha as moedas quando a câmara mexe, sem as contar duas vezes', () => {
    const imagens = Array.from({ length: 12 }, (_, i) => [moeda(20, 0.2 + i * 0.03, 0.4), moeda(20, 0.45 + i * 0.03, 0.4)]);
    const pecas = ver(imagens);
    expect(contarPecas(pecas)).toEqual({ 20: 2 });
    expect(pecas.map((p) => p.id)).toEqual([1, 2]);
  });

  it('uma imagem enganada não muda a opinião', () => {
    const certa = moeda(10, 0.5, 0.5);
    const errada = { ...certa, pontos: moeda(20, 0, 0).pontos };
    expect(contarPecas(ver([...repetir(5, [certa]), [errada]]))).toEqual({ 10: 1 });
    // Mas se for sempre assim, é porque a moeda é outra.
    expect(contarPecas(ver([...repetir(5, [certa]), ...repetir(15, [errada])]))).toEqual({ 20: 1 });
  });

  it('uma moeda duvidosa não anda a trocar de valor', () => {
    const dez = moeda(10, 0.5, 0.5, { 10: 0.5, 50: 0.4 });
    const cinquenta = { ...dez, pontos: moeda(50, 0, 0, { 10: 0.35, 50: 0.6 }).pontos };
    const imagens = [...repetir(6, [dez]), ...Array.from({ length: 40 }, (_, i) => (i % 8 < 5 ? [cinquenta] : [dez]))];
    let seguidas = NADA;
    const valores = imagens.flatMap((im) => pecasDe((seguidas = acompanhar(seguidas, im))).map((p) => p.denominacao));
    expect(valores).toHaveLength(imagens.length - 1);
    expect(new Set(valores)).toEqual(new Set([10]));
    // Ao parar fica o que se estava a ver, mesmo que a última imagem diga outra coisa.
    expect(pecasEm(acompanhar(seguidas, [cinquenta]), [cinquenta])).toMatchObject([{ denominacao: 10 }]);
  });

  it('ao parar só conta o que está na última imagem', () => {
    const duas = repetir(6, [moeda(100, 0.3, 0.3), moeda(200, 0.7, 0.7)]).reduce(acompanhar, NADA);
    const ultima = [moeda(100, 0.3, 0.3)];
    expect(contarPecas(pecasEm(acompanhar(duas, ultima), ultima))).toEqual({ 100: 1 });
  });

  it('não conta o que o modelo quase não reconhece', () => {
    expect(ver(repetir(6, [moeda(50, 0.5, 0.5, { 50: 0.9 }, 0.3)]))).toEqual([]);
  });

  it('os tamanhos tiram as dúvidas entre moedas da mesma cor', () => {
    // Sozinho, o modelo dizia 20 cêntimos.
    const duvidosa = moeda(10, 0.2, 0.2, { 10: 0.4, 20: 0.5 });
    expect(contarPecas(reconhecer([duvidosa]))).toEqual({ 20: 1 });
    expect(contarPecas(reconhecer([duvidosa, moeda(100, 0.6, 0.6), moeda(50, 0.8, 0.3)]))).toEqual({ 10: 1, 50: 1, 100: 1 });
    // Com muitas moedas à volta, o tamanho vence até uma certeza do modelo.
    const teimosa = moeda(10, 0.1, 0.4, { 10: 0.01, 50: 0.9 });
    const outras = [moeda(200, 0.3, 0.1), moeda(100, 0.7, 0.1), moeda(50, 0.5, 0.3), moeda(20, 0.8, 0.3), moeda(200, 0.5, 0.5), moeda(50, 0.7, 0.6), moeda(100, 0.3, 0.7)];
    expect(reconhecer([teimosa, ...outras])[0]!.denominacao).toBe(10);
    // Com poucas não: pode estar inclinada ou mais perto.
    const perto = { ...moeda(1, 0.2, 0.2), w: 0.16, h: 0.12 };
    expect(contarPecas(reconhecer([perto, moeda(100, 0.6, 0.6), moeda(50, 0.8, 0.3)]))).toEqual({ 1: 1, 50: 1, 100: 1 });
  });

  it('uma moeda em cima de uma nota são duas coisas', () => {
    const nota: Caixa = { x: 0.5, y: 0.5, w: 0.8, h: 0.32, ha: 0.9, pontos: CLASSES.map((c) => (c === 2000 ? 0.9 : 0)) };
    expect(contarPecas(ver(repetir(4, [nota, moeda(200, 0.5, 0.5)])))).toEqual({ 2000: 1, 200: 1 });
  });

  it('confere o troco', () => {
    expect(conferir(44, 44)).toEqual({ estado: 'certo', diferenca: 0 });
    expect(conferir(34, 44)).toEqual({ estado: 'falta', diferenca: 10 });
    expect(conferir(49, 44)).toEqual({ estado: 'sobra', diferenca: 5 });
  });
});
