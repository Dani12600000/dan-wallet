import { beforeEach, describe, expect, it } from 'vitest';
import {
  MIGRACOES,
  criarConta,
  desfazer,
  descreverRemoto,
  gravarMovimento,
  gravarRecontagem,
  gravarRemoto,
  lerCarteira,
  lerContas,
  lerDividas,
  lerHistorico,
  lerQr,
  escreverQr,
  migrar,
  substituirDados,
  total,
  type Bd,
  type RegistoRemoto,
} from '../src';
import { abrirBdNode } from './bdNode';

const AGORA = 1000;
let bd: Bd;
beforeEach(async () => {
  bd = abrirBdNode();
  await migrar(bd);
  await gravarRecontagem(bd, { 2000: 2, 1000: 1, 500: 1 }, 100);
});

const gasto = (mudancas: Partial<RegistoRemoto> = {}) =>
  ({ id: 'a', tipo: 'gasto', data: 200, valor: 1500, descricao: ' café ', conta: 1, ...mudancas }) as RegistoRemoto;
const divida = (mudancas: object = {}) =>
  ({
    id: 'd', tipo: 'divida', data: 200, valor: 1000, juros: 1000, descricao: '', sentido: 'devem_me', pessoa: 'Pai',
    dataLimite: null, conta: null, ...mudancas,
  }) as RegistoRemoto;
const quanto = async () => total(await lerCarteira(bd));

describe('gravar um registo do computador', () => {
  it('fica com a data, a descrição e a conta com que foi feito', async () => {
    const { contaId } = await criarConta(bd, 'Clube', 1500, 150);
    const id = await gravarRemoto(bd, gasto({ conta: contaId } as object), AGORA);
    expect((await lerHistorico(bd, id!))[0]).toMatchObject({ tipo: 'gasto', data: 200, descricao: 'café', carteira: -1500 });
    expect((await lerContas(bd)).map((c) => c.saldo)).toEqual([4000, 0]);
  });

  it('o mesmo nunca entra duas vezes, mesmo que seja desfeito ou venha ao mesmo tempo', async () => {
    const ids = await Promise.all([gravarRemoto(bd, gasto(), AGORA), gravarRemoto(bd, gasto(), AGORA)]);
    expect(ids.filter((i) => i !== null)).toHaveLength(1);
    expect(await quanto()).toBe(4000);
    await desfazer(bd, [ids.find((i) => i !== null)!]);
    expect(await gravarRemoto(bd, gasto(), AGORA)).toBeNull();
    expect(await quanto()).toBe(5500);
  });

  it('se já houve uma recontagem depois, não desconta o dinheiro outra vez', async () => {
    await gravarRecontagem(bd, { 2000: 2 }, 500);
    await gravarRemoto(bd, gasto(), AGORA);
    expect(await lerCarteira(bd)).toEqual({ 2000: 2 });
    expect((await lerHistorico(bd)).map((i) => i.carteira)).toEqual([null, -1500, 5500]);
  });

  it('não propõe notas que entretanto saíram', async () => {
    await gravarMovimento(bd, 'sai', { valor: 1500, troca: { sai: { 1000: 1, 500: 1 }, entra: {} } }, 300);
    await gravarRemoto(bd, gasto(), AGORA);
    expect(await lerCarteira(bd)).toEqual({ 2000: 1, 500: 1 });
  });

  it('se não houver dinheiro ou a conta já não existir, não grava nada e diz porquê', async () => {
    await expect(gravarRemoto(bd, gasto({ valor: 6000 }), AGORA)).rejects.toThrow('Só havia 55,00');
    await expect(gravarRemoto(bd, gasto({ conta: 9 } as object), AGORA)).rejects.toThrow('conta já não existe');
    await expect(gravarRemoto(bd, gasto({ valor: 0.5 }), AGORA)).rejects.toThrow();
    await expect(gravarRemoto(bd, divida({ valor: 9000, conta: 1 }), AGORA)).rejects.toThrow('Só havia');
    expect(await lerHistorico(bd)).toHaveLength(1);
    expect(await lerDividas(bd)).toEqual([]);
    // Não ficou marcado como recebido: corrigido o problema, ainda pode entrar.
    expect(await gravarRemoto(bd, gasto(), AGORA)).not.toBeNull();
  });

  it('dívidas, com e sem mexer na carteira', async () => {
    await gravarRemoto(bd, divida({ dataLimite: '2027-01-15' }), AGORA);
    expect((await lerDividas(bd))[0]).toMatchObject({ pessoa: 'Pai', falta: 2000, dataLimite: '2027-01-15', criadaEm: 200 });
    expect(await quanto()).toBe(5500);
    await gravarRemoto(bd, divida({ id: 'e', conta: 1 }), AGORA);
    expect(await quanto()).toBe(4500);
    await gravarRemoto(bd, divida({ id: 'f', conta: 1, sentido: 'eu_devo', juros: 0 }), AGORA);
    expect(await quanto()).toBe(5500);
  });

  it('um relógio adiantado no computador não cria registos no futuro', async () => {
    const id = await gravarRemoto(bd, gasto({ data: 99999 }), AGORA);
    expect((await lerHistorico(bd, id!))[0]!.data).toBe(AGORA);
  });

  it('desfazem-se vários de uma vez, mas só se forem os últimos', async () => {
    const a = (await gravarRemoto(bd, gasto(), AGORA))!;
    const b = (await gravarRemoto(bd, divida({ conta: 1 }), AGORA))!;
    await expect(desfazer(bd, [a])).rejects.toThrow('última');
    await desfazer(bd, [a, b]);
    expect(await quanto()).toBe(5500);
    expect(await lerDividas(bd)).toEqual([]);
  });

  it('depois de repor uma cópia antiga, volta a poder entrar o que ela não tinha', async () => {
    const copia = abrirBdNode();
    await migrar(copia);
    await gravarRecontagem(copia, { 2000: 1 }, 100);
    await gravarRemoto(bd, gasto(), AGORA);
    await substituirDados(bd, copia);
    expect(await gravarRemoto(bd, gasto(), AGORA)).not.toBeNull();
  });
});

it('atualiza os dados da 0.6.0 sem mudar nada', async () => {
  const antiga = abrirBdNode();
  await migrar(antiga, MIGRACOES.slice(0, 3));
  await gravarRecontagem(antiga, { 2000: 3 }, 1);
  const antes = await lerHistorico(antiga);
  await migrar(antiga);
  expect(await lerHistorico(antiga)).toEqual(antes);
  expect(await antiga.ler('SELECT * FROM recebido')).toEqual([]);
});

it('descreve cada registo, e o QR vai e volta', () => {
  const texto = (r: RegistoRemoto) => descreverRemoto(r).replace(/\s/g, ' ');
  expect(texto(gasto())).toBe('Gastei 15,00 €');
  expect(texto(divida())).toBe('Pai deve-me 20,00 €');
  expect(texto(divida({ sentido: 'eu_devo', juros: 0 }))).toBe('Devo 10,00 € a Pai');
  const destino = { endereco: '192.168.1.3', porta: 41870, chave: 'ab'.repeat(32) };
  expect(lerQr(escreverQr(destino))).toEqual(destino);
  expect(lerQr(escreverQr(destino).replace('carteira2', 'carteira1'))).toBeNull();
});
