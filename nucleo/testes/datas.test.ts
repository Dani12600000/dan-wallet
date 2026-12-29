import { describe, expect, it } from 'vitest';
import { carimbo, diaDe, formatarData, formatarDataHora, formatarDia, lerDia } from '../src';

const momento = new Date(2026, 11, 29, 9, 5, 7).getTime();

it('formata datas e horas', () => {
  expect(formatarData(momento)).toBe('29/12/2026');
  expect(formatarDataHora(momento)).toBe('29/12/2026 às 09:05');
  expect(diaDe(momento)).toBe('2026-12-29');
  expect(formatarDia('2027-01-05')).toBe('05/01/2027');
  expect(carimbo(momento)).toBe('2026-12-29-090507');
});

describe('lerDia', () => {
  it.each([
    ['31/12/2026', '2026-12-31'],
    ['5-1-27', '2027-01-05'],
    ['31/12', '2026-12-31'],
    ['29/12', '2026-12-29'],
    ['1/1', '2027-01-01'],
    ['29/2/2028', '2028-02-29'],
  ])('aceita %s', (texto, esperado) => {
    expect(lerDia(texto, '2026-12-29')).toBe(esperado);
  });

  it.each(['', '31', '31/11/2026', '29/2/2027', '0/1', '1/13', 'amanhã'])('recusa "%s"', (texto) => {
    expect(lerDia(texto, '2026-12-29')).toBeNull();
  });
});
