import { describe, expect, it } from 'vitest';
import { diferenca, resumir, saoValidas, somar, total, QUANTIDADE_MAXIMA } from '../src';

describe('total e resumo', () => {
  it('uma carteira vazia vale zero', () => {
    expect(total({})).toBe(0);
  });

  it('separa notas de moedas', () => {
    expect(resumir({ 2000: 1, 500: 2, 200: 3, 1: 4 })).toEqual({
      total: 3604,
      notas: { quantidade: 3, valor: 3000 },
      moedas: { quantidade: 7, valor: 604 },
    });
  });

  it('conta a nota de 500 € mesmo que esteja escondida', () => {
    expect(resumir({ 50000: 1 }).total).toBe(50000);
  });
});

describe('diferenca', () => {
  it('só traz o que mudou, com sinal', () => {
    expect(diferenca({ 500: 2, 100: 1, 20: 3 }, { 500: 1, 100: 1, 50: 2 })).toEqual({ 500: -1, 50: 2, 20: -3 });
  });

  it('aplicada ao estado anterior dá o novo', () => {
    const antes = { 1000: 2, 50: 4 };
    const depois = { 500: 1, 50: 1 };
    expect(somar(antes, diferenca(antes, depois))).toEqual(depois);
  });

  it('é vazia quando nada mudou, mesmo com zeros explícitos', () => {
    expect(diferenca({ 500: 1 }, { 500: 1, 100: 0 })).toEqual({});
  });
});

describe('saoValidas', () => {
  it('aceita zero e recusa negativos, decimais e exageros', () => {
    expect(saoValidas({ 500: 0 })).toBe(true);
    expect(saoValidas({ 500: -1 })).toBe(false);
    expect(saoValidas({ 500: 1.5 })).toBe(false);
    expect(saoValidas({ 500: NaN })).toBe(false);
    expect(saoValidas({ 500: QUANTIDADE_MAXIMA + 1 })).toBe(false);
  });
});
