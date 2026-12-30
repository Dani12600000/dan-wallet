import { beforeEach, describe, expect, it } from 'vitest';
import {
  ErroExcesso,
  acrescentarExtra,
  chaveDoNome,
  criarDivida,
  desfazer,
  gravarRecontagem,
  lerCarteira,
  lerDivida,
  lerDividas,
  lerPessoa,
  lerPessoas,
  lerRegistos,
  lerTotaisDividas,
  migrar,
  registarPagamento,
  saldo,
  type Bd,
  type Sentido,
} from '../src';
import { abrirBdNode } from './bdNode';

let bd: Bd;
beforeEach(async () => {
  bd = abrirBdNode();
  await migrar(bd);
});

const criar = (valor: number, pessoa = 'João', sentido: Sentido = 'devem_me', agora = 1) =>
  criarDivida(bd, { pessoa, sentido, valor }, agora);
const contar = async (tabela: string) => (await bd.ler<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabela}`))[0]!.n;

describe('criar', () => {
  it('guarda pessoa, valor, sentido e os campos opcionais', async () => {
    const { dividaId } = await criarDivida(
      bd,
      { pessoa: '  Ana   Reis ', sentido: 'eu_devo', valor: 1250, descricao: ' Jantar ', dataLimite: '2027-01-15' },
      5,
    );
    expect(await lerDivida(bd, dividaId)).toMatchObject({
      pessoa: 'Ana Reis',
      sentido: 'eu_devo',
      falta: 1250,
      descricao: 'Jantar',
      dataLimite: '2027-01-15',
      criadaEm: 5,
    });
  });

  it('reconhece a mesma pessoa com maiúsculas, acentos ou espaços diferentes', async () => {
    await criar(100, 'João');
    await criar(200, ' JOAO ');
    expect(await lerPessoas(bd)).toMatchObject([{ nome: 'João', saldo: 300 }]);
    expect(chaveDoNome('Conceição  Araújo')).toBe('conceicao araujo');
  });

  it.each([0, -5, 1.5, NaN])('recusa o valor %s', async (valor) => {
    await expect(criar(valor)).rejects.toThrow();
    expect(await contar('acao')).toBe(0);
  });

  it('recusa um nome vazio', async () => {
    await expect(criar(100, '   ')).rejects.toThrow('nome');
    expect(await contar('pessoa')).toBe(0);
  });
});

describe('extras e pagamentos', () => {
  it('O João deve-me 10 €, extra de 5 €, paga 8 €: faltam 7 €', async () => {
    const { dividaId } = await criar(1000);
    await acrescentarExtra(bd, dividaId, 500, { motivo: 'mais o almoço' }, 2);
    await registarPagamento(bd, dividaId, 800, {}, 3);
    expect((await lerDivida(bd, dividaId))!.falta).toBe(700);
    expect(await lerRegistos(bd, dividaId)).toMatchObject([
      { tipo: 'pagamento', valor: 800, motivo: null, data: 3 },
      { tipo: 'extra', valor: 500, motivo: 'mais o almoço', data: 2 },
      { tipo: 'inicial', valor: 1000, motivo: null, data: 1 },
    ]);
  });

  it('O João deve 7 € e paga 10 €: avisa e não grava', async () => {
    const { dividaId } = await criar(700);
    const erro = await registarPagamento(bd, dividaId, 1000, {}, 2).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroExcesso);
    expect(erro).toMatchObject({ falta: 700, excesso: 300 });
    expect((await lerDivida(bd, dividaId))!.falta).toBe(700);
    expect(await contar('acao')).toBe(1);
  });

  it('O João deve 7 € e paga 10 €: se eu aceitar, fico a dever-lhe 3 €', async () => {
    const { dividaId } = await criar(700);
    await registarPagamento(bd, dividaId, 1000, { excessoComoDivida: true }, 2);
    expect((await lerDivida(bd, dividaId))!.falta).toBe(0);
    expect(await lerTotaisDividas(bd)).toEqual({ devem_me: 0, eu_devo: 300 });
    expect((await lerPessoas(bd))[0]!.saldo).toBe(-300);
  });

  it('Recebo 20 € de uma dívida por MB Way: a dívida desce, a carteira não muda', async () => {
    await gravarRecontagem(bd, { 500: 3 }, 1);
    const { dividaId } = await criar(5000);
    await registarPagamento(bd, dividaId, 2000, {}, 2);
    expect((await lerDivida(bd, dividaId))!.falta).toBe(3000);
    expect(await lerCarteira(bd)).toEqual({ 500: 3 });
  });

  it('uma dívida paga recusa mais pagamentos, mas um extra volta a abri-la', async () => {
    const { dividaId } = await criar(500);
    await registarPagamento(bd, dividaId, 500, {}, 2);
    await expect(registarPagamento(bd, dividaId, 100, {}, 3)).rejects.toThrow('já está paga');
    await acrescentarExtra(bd, dividaId, 200, {}, 4);
    expect((await lerDivida(bd, dividaId))!.falta).toBe(200);
  });

  it('dois toques seguidos em "pagou tudo" só gravam um pagamento', async () => {
    const { dividaId } = await criar(500);
    const r = await Promise.allSettled([1, 2].map((t) => registarPagamento(bd, dividaId, 500, {}, t)));
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await lerDivida(bd, dividaId))!.falta).toBe(0);
  });

  it('se falhar a meio do excesso, não fica nem o pagamento', async () => {
    const { dividaId } = await criar(700);
    await bd.executar(`CREATE TRIGGER avaria BEFORE INSERT ON divida BEGIN SELECT RAISE(ABORT, 'avaria'); END`);
    await expect(registarPagamento(bd, dividaId, 1000, { excessoComoDivida: true }, 2)).rejects.toThrow('avaria');
    expect((await lerDivida(bd, dividaId))!.falta).toBe(700);
  });
});

describe('totais e pessoas', () => {
  it('os totais não descontam um sentido no outro, o saldo da pessoa desconta', async () => {
    await criar(1000, 'João', 'devem_me');
    await criar(300, 'João', 'eu_devo');
    expect(await lerTotaisDividas(bd)).toEqual({ devem_me: 1000, eu_devo: 300 });
    const joao = (await lerPessoa(bd, (await lerPessoas(bd))[0]!.id))!;
    expect(saldo(joao.dividas)).toBe(700);
    expect(joao.registos).toHaveLength(2);
  });

  it('quem apareceu mais recentemente vem primeiro', async () => {
    await criar(100, 'Ana', 'devem_me', 1);
    await criar(100, 'Rui', 'devem_me', 2);
    await criar(100, 'Ana', 'devem_me', 3);
    expect((await lerPessoas(bd)).map((p) => p.nome)).toEqual(['Ana', 'Rui']);
    expect((await lerDividas(bd)).map((d) => d.pessoa)).toEqual(['Ana', 'Rui', 'Ana']);
  });
});

describe('desfazer', () => {
  it('uma dívida nova desaparece, com a pessoa se não tiver mais nada', async () => {
    const { acaoId } = await criar(100);
    await desfazer(bd, [acaoId]);
    expect([await contar('acao'), await contar('divida'), await contar('divida_registo'), await contar('pessoa')]).toEqual([0, 0, 0, 0]);
  });

  it('um pagamento com excesso desfaz também a dívida contrária', async () => {
    const { dividaId } = await criar(700);
    const { acaoId } = await registarPagamento(bd, dividaId, 1000, { excessoComoDivida: true }, 2);
    await desfazer(bd, [acaoId]);
    expect(await lerTotaisDividas(bd)).toEqual({ devem_me: 700, eu_devo: 0 });
    expect(await contar('divida')).toBe(1);
  });

  it('uma recontagem volta ao que estava', async () => {
    await gravarRecontagem(bd, { 500: 2 }, 1);
    const { acaoId } = await gravarRecontagem(bd, { 500: 1, 100: 3 }, 2);
    await desfazer(bd, [acaoId]);
    expect(await lerCarteira(bd)).toEqual({ 500: 2 });
  });

  it('só aceita a última ação', async () => {
    const primeira = await criar(100);
    await criar(200);
    await expect(desfazer(bd, [primeira.acaoId])).rejects.toThrow('última');
    expect(await contar('divida')).toBe(2);
  });
});
