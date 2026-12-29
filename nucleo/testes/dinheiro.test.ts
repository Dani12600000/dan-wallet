import { describe, expect, it } from 'vitest';
import { formatarDiferenca, formatarEuros, lerEuros, nomeDenominacao } from '../src';

const semEspacosFixos = (texto: string) => texto.replace(/\u00a0/g, ' ');

describe('formatarEuros', () => {
  it.each([
    [0, '0,00 €'],
    [5, '0,05 €'],
    [1250, '12,50 €'],
    [100000, '1 000,00 €'],
    [123456789, '1 234 567,89 €'],
    [-340, '−3,40 €'],
  ])('%i → %s', (valor, esperado) => {
    expect(semEspacosFixos(formatarEuros(valor))).toBe(esperado);
  });

  it('recusa valores que não sejam cêntimos inteiros', () => {
    expect(() => formatarEuros(12.5)).toThrow();
    expect(() => formatarEuros(NaN)).toThrow();
  });
});

it('formatarDiferenca mostra sempre o sinal, menos no zero', () => {
  expect(semEspacosFixos(formatarDiferenca(500))).toBe('+5,00 €');
  expect(semEspacosFixos(formatarDiferenca(-500))).toBe('−5,00 €');
  expect(semEspacosFixos(formatarDiferenca(0))).toBe('0,00 €');
});

it('nomeDenominacao', () => {
  expect(semEspacosFixos(nomeDenominacao(20000))).toBe('200 €');
  expect(semEspacosFixos(nomeDenominacao(100))).toBe('1 €');
  expect(semEspacosFixos(nomeDenominacao(50))).toBe('50 cênt.');
});

describe('lerEuros', () => {
  it.each([
    ['3,40', 340],
    ['3.40', 340],
    ['3,4', 340],
    ['3,', 300],
    ['3', 300],
    [',5', 50],
    [' 12,50 € ', 1250],
    ['0,29', 29],
    ['1,15', 115],
    ['19,99', 1999],
  ])('aceita "%s"', (texto, esperado) => {
    expect(lerEuros(texto)).toBe(esperado);
  });

  it.each(['', ',', 'abc', '-5', '3,405', '1.234', '1.234,50', '3,4,0', '1e3'])('recusa "%s"', (texto) => {
    expect(lerEuros(texto)).toBeNull();
  });

  it('lê de volta todos os valores que formata, de 0 a 200 €', () => {
    for (let valor = 0; valor <= 20000; valor++) {
      if (lerEuros(formatarEuros(valor)) !== valor) throw new Error(`falhou em ${valor}`);
    }
  });
});
