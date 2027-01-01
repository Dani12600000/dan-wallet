import { beforeEach, describe, expect, it } from 'vitest';
import {
  DENOMINACOES,
  MIGRACOES,
  acrescentarExtra,
  calcularJuros,
  combinar,
  criarDivida,
  descreverRegra,
  desfazer,
  gravarJuros,
  gravarMexeCarteira,
  gravarMovimento,
  gravarRecontagem,
  jurosAoAlterar,
  lerCarteira,
  lerDivida,
  lerDividas,
  lerJuros,
  lerMexeCarteira,
  lerRegistos,
  migrar,
  prepararCopia,
  problemaDaTroca,
  propor,
  registarPagamento,
  substituirDados,
  sugerirTroco,
  total,
  type Bd,
  type Quantidades,
} from '../src';
import { abrirBdNode } from './bdNode';

describe('escolher notas e moedas', () => {
  it('0,60 € com 1 × 0,50 e 3 × 0,20 são as três de 0,20', () => {
    expect(propor('sai', 60, { 50: 1, 20: 3 })).toEqual({ sai: { 20: 3 }, entra: {} });
  });

  it('3,40 € só com uma nota de 5 € dá 1,60 € de troco', () => {
    expect(propor('sai', 340, { 500: 1 })).toEqual({ sai: { 500: 1 }, entra: { 100: 1, 50: 1, 10: 1 } });
  });

  it('sem valor exato, passa pelo mínimo possível', () => {
    expect(combinar(340, { 1000: 1, 500: 1, 200: 1, 100: 1, 50: 2 })).toEqual({ 200: 1, 100: 1, 50: 1 });
  });

  it('em igualdade usa menos peças', () => {
    expect(combinar(8000, { 5000: 1, 2000: 4, 1000: 3 })).toEqual({ 5000: 1, 2000: 1, 1000: 1 });
  });

  it('não chega: não propõe nada', () => {
    expect(propor('sai', 1001, { 1000: 1 })).toBeNull();
    expect(combinar(100, {})).toBeNull();
  });

  it('dá sempre o melhor resultado, comparado com experimentar tudo', () => {
    let semente = 7;
    const sorteio = (n: number) => (semente = (semente * 48271) % 2147483647) % n;
    const usadas = [500, 200, 100, 50, 20, 10, 5, 2, 1] as const;
    for (let volta = 0; volta < 300; volta++) {
      const tem: Quantidades = {};
      for (const d of usadas) if (sorteio(2)) tem[d] = sorteio(4);
      const valor = 1 + sorteio(1200);
      // Todas as somas possíveis, com o menor número de peças de cada uma.
      let somas = new Map([[0, 0]]);
      for (const d of usadas) {
        const novas = new Map(somas);
        for (const [s, p] of somas) {
          for (let q = 1; q <= (tem[d] ?? 0); q++) novas.set(s + q * d, Math.min(novas.get(s + q * d) ?? Infinity, p + q));
        }
        somas = novas;
      }
      const melhor = Math.min(...[...somas.keys()].filter((s) => s >= valor));
      const obtido = combinar(valor, tem);
      if (melhor === Infinity) {
        expect(obtido).toBeNull();
        continue;
      }
      expect(total(obtido!)).toBe(melhor);
      expect(DENOMINACOES.reduce((n, d) => n + (obtido![d] ?? 0), 0)).toBe(somas.get(melhor));
      for (const d of DENOMINACOES) expect(obtido![d] ?? 0).toBeLessThanOrEqual(tem[d] ?? 0);
    }
  });

  it('ao receber, sugere notas comuns; o troco que dou sai do que tenho', () => {
    expect(propor('entra', 23750, {})).toEqual({ entra: { 5000: 4, 2000: 1, 1000: 1, 500: 1, 200: 1, 50: 1 }, sai: {} });
    expect(sugerirTroco('entra', 2000, { 5000: 1 }, { 2000: 1, 1000: 1 })).toEqual({ 2000: 1, 1000: 1 });
    expect(sugerirTroco('entra', 2000, { 5000: 1 }, { 2000: 2 })).toEqual({});
  });

  it('explica porque é que não se pode gravar', () => {
    const tem = { 500: 1, 100: 2 };
    expect(problemaDaTroca('sai', 340, { sai: { 500: 1 }, entra: { 100: 1 } }, tem)).toMatch(/0,60.€ a mais/);
    expect(problemaDaTroca('sai', 340, { sai: { 100: 2 }, entra: {} }, tem)).toMatch(/Faltam 1,40/);
    expect(problemaDaTroca('sai', 300, { sai: { 100: 3 }, entra: {} }, tem)).toMatch(/não tens/);
    expect(problemaDaTroca('sai', 340, { sai: { 500: 1 }, entra: { 100: 1, 50: 1, 10: 1 } }, tem)).toBeNull();
  });
});

const REGRA = { minimo: 1000, taxa: 1000 };

describe('juros', () => {
  it.each([
    [1000, 1000],
    [5000, 1000],
    [10000, 1000],
    [10001, 1000],
    [15000, 1500],
    [20000, 2000],
    [12345, 1235],
  ])('%i cêntimos pagam %i', (valor, juros) => expect(calcularJuros(valor, REGRA)).toBe(juros));

  it('cada regra dá os seus, e sem regra não há', () => {
    expect(calcularJuros(20000, null)).toBe(0);
    expect(calcularJuros(20000, { minimo: 0, taxa: 250 })).toBe(500);
    expect(calcularJuros(20000, { minimo: 300, taxa: 0 })).toBe(300);
  });

  it('ao alterar, ficam os combinados se o valor ou a regra não deixarem fazer outra conta', () => {
    const antes = { valor: 1000, juros: 700 };
    expect(jurosAoAlterar(1000, antes, REGRA)).toBe(700);
    expect(jurosAoAlterar(20000, antes, REGRA)).toBe(2000);
    expect(jurosAoAlterar(20000, antes, null)).toBe(700);
    expect(jurosAoAlterar(1000, { valor: 1000, juros: 0 }, REGRA)).toBe(1000);
  });

  it('a regra descreve-se por palavras', () => {
    const texto = (minimo: number, taxa: number) => descreverRegra({ minimo, taxa }).replace('\u00a0', ' ');
    expect(texto(1000, 1000)).toBe('10%, no mínimo 10,00 €');
    expect(texto(0, 250)).toBe('2,5%');
    expect(texto(500, 0)).toBe('5,00 € fixos');
  });

  it('a regra grava-se, desliga-se e recusa o que não faz sentido', async () => {
    const bd = abrirBdNode();
    await migrar(bd);
    expect(await lerJuros(bd)).toBeNull();
    await gravarJuros(bd, { minimo: 0, taxa: 250 });
    expect(await lerJuros(bd)).toEqual({ minimo: 0, taxa: 250 });
    await expect(gravarJuros(bd, { minimo: 0, taxa: 0 })).rejects.toThrow('Escreve uma percentagem');
    await expect(gravarJuros(bd, { minimo: 0, taxa: 10001 })).rejects.toThrow('100%');
    expect(await lerJuros(bd)).toEqual({ minimo: 0, taxa: 250 });
    await gravarJuros(bd, null);
    expect(await lerJuros(bd)).toBeNull();
  });
});

describe('gravar', () => {
  let bd: Bd;
  beforeEach(async () => {
    bd = abrirBdNode();
    await migrar(bd);
    await gravarRecontagem(bd, { 2000: 1, 1000: 1, 500: 1 }, 1);
  });
  const acoes = async () => (await bd.ler<{ n: number }>('SELECT COUNT(*) AS n FROM acao'))[0]!.n;

  it('gasto com troco, e desfazer', async () => {
    const troca = propor('sai', 340, await lerCarteira(bd))!;
    const { acaoId } = await gravarMovimento(bd, 'sai', { valor: 340, descricao: ' Café ', troca }, 2);
    expect(await lerCarteira(bd)).toEqual({ 2000: 1, 1000: 1, 100: 1, 50: 1, 10: 1 });
    expect(await bd.ler('SELECT tipo, descricao FROM acao WHERE id = ?', [acaoId])).toEqual([{ tipo: 'gasto', descricao: 'Café' }]);
    await desfazer(bd, [acaoId]);
    expect(await lerCarteira(bd)).toEqual({ 2000: 1, 1000: 1, 500: 1 });
  });

  it('gastar mais do que tenho não grava e explica porquê', async () => {
    await expect(gravarMovimento(bd, 'sai', { valor: 5000, troca: { sai: { 5000: 1 }, entra: {} } }, 2)).rejects.toThrow(
      /Só tens 35,00.€ na carteira. Faltam 15,00/,
    );
    expect(await acoes()).toBe(1);
  });

  it('recebimento com troco dado por mim', async () => {
    await gravarMovimento(bd, 'entra', { valor: 2000, troca: { entra: { 5000: 1 }, sai: { 2000: 1, 1000: 1 } } }, 2);
    expect(await lerCarteira(bd)).toEqual({ 5000: 1, 500: 1 });
  });

  it('empresto 10 € com juros: a carteira perde 10 €, a dívida fica em 20 €', async () => {
    const { dividaId, acaoId } = await criarDivida(
      bd,
      { pessoa: 'Pai', sentido: 'devem_me', valor: 1000, juros: calcularJuros(1000, REGRA), troca: { sai: { 1000: 1 }, entra: {} } },
      2,
    );
    expect((await lerDivida(bd, dividaId))!.falta).toBe(2000);
    expect(total(await lerCarteira(bd))).toBe(2500);
    expect(await lerRegistos(bd, dividaId)).toMatchObject([
      { tipo: 'extra', valor: 1000, juros: 1 },
      { tipo: 'inicial', valor: 1000, juros: 0 },
    ]);
    await desfazer(bd, [acaoId]);
    expect(await lerDividas(bd)).toEqual([]);
    expect(total(await lerCarteira(bd))).toBe(3500);
  });

  it('extra com juros, e eu devo: o dinheiro entra', async () => {
    const { dividaId } = await criarDivida(bd, { pessoa: 'Ana', sentido: 'eu_devo', valor: 1000, troca: { entra: { 1000: 1 }, sai: {} } }, 2);
    await acrescentarExtra(bd, dividaId, 20000, { motivo: 'renda', juros: 2000, troca: { entra: { 5000: 4 }, sai: {} } }, 3);
    expect((await lerDivida(bd, dividaId))!.falta).toBe(23000);
    expect(total(await lerCarteira(bd))).toBe(3500 + 1000 + 20000);
  });

  it('pagamento a mais: entra tudo na carteira e fico a dever o excesso', async () => {
    const { dividaId } = await criarDivida(bd, { pessoa: 'João', sentido: 'devem_me', valor: 700 }, 2);
    const troca = { entra: { 1000: 1 }, sai: {} };
    await expect(registarPagamento(bd, dividaId, 1000, { troca }, 3)).rejects.toThrow(/3,00.€ a mais/);
    expect(total(await lerCarteira(bd))).toBe(3500);
    await registarPagamento(bd, dividaId, 1000, { troca, excessoComoDivida: true }, 3);
    expect(total(await lerCarteira(bd))).toBe(4500);
    expect((await lerDividas(bd)).map((d) => [d.sentido, d.falta])).toEqual(expect.arrayContaining([['devem_me', 0], ['eu_devo', 300]]));
  });

  it('se as notas não baterem certo, nem a dívida fica gravada', async () => {
    await expect(
      criarDivida(bd, { pessoa: 'Pai', sentido: 'devem_me', valor: 1000, troca: { sai: { 500: 1 }, entra: {} } }, 2),
    ).rejects.toThrow(/Faltam 5,00/);
    expect(await lerDividas(bd)).toEqual([]);
    expect(await acoes()).toBe(1);
    expect(await bd.ler('SELECT * FROM pessoa')).toEqual([]);
  });

  it('lembra a última escolha de "mexeu na minha carteira"', async () => {
    expect(await lerMexeCarteira(bd)).toBe(false);
    await gravarMexeCarteira(bd, true);
    expect(await lerMexeCarteira(bd)).toBe(true);
  });
});

it('quem vem da versão anterior mantém as dívidas, sem juros', async () => {
  const bd = abrirBdNode();
  await migrar(bd, MIGRACOES.slice(0, 1));
  await bd.executar(`
    INSERT INTO pessoa VALUES (1, 'Pai', 'pai');
    INSERT INTO acao (id, tipo, data, criada_em) VALUES (1, 'divida_nova', 1, 1);
    INSERT INTO divida (id, pessoa_id, sentido) VALUES (1, 1, 'devem_me');
    INSERT INTO divida_registo (divida_id, acao_id, tipo, valor) VALUES (1, 1, 'inicial', 1000);`);
  await prepararCopia(bd);
  expect(await lerRegistos(bd, 1)).toMatchObject([{ valor: 1000, juros: 0 }]);
  // Fica com a regra que a app tinha antes de se poder escolher.
  expect(await lerJuros(bd)).toEqual(REGRA);

  // E uma cópia feita nessa versão repõe-se na atual.
  const atual = abrirBdNode();
  await migrar(atual);
  await substituirDados(atual, bd);
  expect(await lerRegistos(atual, 1)).toEqual(await lerRegistos(bd, 1));
});
