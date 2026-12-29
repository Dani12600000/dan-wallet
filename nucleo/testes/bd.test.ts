import { beforeEach, describe, expect, it } from 'vitest';
import {
  ErroVersaoFutura,
  MIGRACOES,
  gravarMostrar500,
  gravarRecontagem,
  lerCarteira,
  lerMostrar500,
  migrar,
  type Bd,
} from '../src';
import { abrirBdNode } from './bdNode';

let bd: Bd;
beforeEach(async () => {
  bd = abrirBdNode();
  await migrar(bd);
});

const contar = async (tabela: string) => (await bd.ler<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabela}`))[0]!.n;

describe('migrações', () => {
  it('deixa a base de dados na última versão e repetir não faz nada', async () => {
    await gravarRecontagem(bd, { 500: 1 }, 1);
    await migrar(bd);
    expect(await bd.ler('PRAGMA user_version')).toEqual([{ user_version: MIGRACOES.length }]);
    expect(await lerCarteira(bd)).toEqual({ 500: 1 });
  });

  it('uma migração nova mantém os dados que já existiam', async () => {
    await gravarRecontagem(bd, { 2000: 3, 1: 7 }, 1);
    await migrar(bd, [...MIGRACOES, 'ALTER TABLE acao ADD COLUMN nova TEXT;']);
    expect(await lerCarteira(bd)).toEqual({ 2000: 3, 1: 7 });
  });

  it('uma migração que falha a meio não deixa nada alterado', async () => {
    await gravarRecontagem(bd, { 500: 1 }, 1);
    await expect(migrar(bd, [...MIGRACOES, 'CREATE TABLE meia (x); DROP TABLE nao_existe;'])).rejects.toThrow();
    expect(await bd.ler('PRAGMA user_version')).toEqual([{ user_version: MIGRACOES.length }]);
    expect(await bd.ler("SELECT name FROM sqlite_master WHERE name = 'meia'")).toEqual([]);
    expect(await lerCarteira(bd)).toEqual({ 500: 1 });
  });

  it('recusa dados de uma versão mais recente da app', async () => {
    await bd.executar(`PRAGMA user_version = ${MIGRACOES.length + 1}`);
    await expect(migrar(bd)).rejects.toThrow(ErroVersaoFutura);
  });
});

describe('recontagem', () => {
  it('a primeira contagem cria a carteira', async () => {
    expect((await gravarRecontagem(bd, { 1000: 2, 50: 3 }, 1)).acerto).toEqual({ 1000: 2, 50: 3 });
    expect(await lerCarteira(bd)).toEqual({ 1000: 2, 50: 3 });
  });

  it('guarda só a diferença e o estado bate certo com a soma dos movimentos', async () => {
    await gravarRecontagem(bd, { 1000: 2, 50: 3 }, 1);
    expect((await gravarRecontagem(bd, { 1000: 1, 50: 3, 20: 1 }, 2)).acerto).toEqual({ 1000: -1, 20: 1 });
    expect(await lerCarteira(bd)).toEqual({ 1000: 1, 50: 3, 20: 1 });
    expect(await bd.ler('SELECT denominacao, diferenca FROM acao_linha WHERE acao_id = 2 ORDER BY denominacao')).toEqual([
      { denominacao: 20, diferenca: 1 },
      { denominacao: 1000, diferenca: -1 },
    ]);
  });

  it('fica registada mesmo quando está tudo certo', async () => {
    await gravarRecontagem(bd, { 500: 1 }, 1);
    expect((await gravarRecontagem(bd, { 500: 1 }, 2)).acerto).toEqual({});
    expect(await contar('acao')).toBe(2);
  });

  it('guarda também o que foi contado', async () => {
    await gravarRecontagem(bd, { 500: 4 }, 1);
    expect(await bd.ler('SELECT denominacao, quantidade FROM contagem_linha WHERE quantidade > 0')).toEqual([
      { denominacao: 500, quantidade: 4 },
    ]);
  });

  it('recusa quantidades negativas ou decimais e não grava nada', async () => {
    await expect(gravarRecontagem(bd, { 500: -1 }, 1)).rejects.toThrow();
    await expect(gravarRecontagem(bd, { 500: 0.5 }, 1)).rejects.toThrow();
    expect(await contar('acao')).toBe(0);
  });

  it('se falhar a meio, não fica nada gravado', async () => {
    await bd.executar(`
      CREATE TRIGGER avaria BEFORE INSERT ON acao_linha WHEN NEW.denominacao = 20
      BEGIN SELECT RAISE(ABORT, 'avaria'); END`);
    await expect(gravarRecontagem(bd, { 1000: 1, 20: 1 }, 1)).rejects.toThrow('avaria');
    expect([await contar('acao'), await contar('acao_linha'), await contar('contagem_linha')]).toEqual([0, 0, 0]);
  });

  it('duas gravações ao mesmo tempo não se misturam', async () => {
    await Promise.all([gravarRecontagem(bd, { 500: 3 }, 1), gravarRecontagem(bd, { 500: 1, 100: 2 }, 2)]);
    expect(await lerCarteira(bd)).toEqual({ 500: 1, 100: 2 });
  });
});

describe('nota de 500 €', () => {
  it('começa escondida e pode ser ativada', async () => {
    expect(await lerMostrar500(bd)).toBe(false);
    await gravarMostrar500(bd, true);
    expect(await lerMostrar500(bd)).toBe(true);
  });

  it('não se pode esconder enquanto houver alguma', async () => {
    await gravarMostrar500(bd, true);
    await gravarRecontagem(bd, { 50000: 1 }, 1);
    await expect(gravarMostrar500(bd, false)).rejects.toThrow('500');
    expect(await lerMostrar500(bd)).toBe(true);
    await gravarRecontagem(bd, {}, 2);
    await gravarMostrar500(bd, false);
    expect(await lerMostrar500(bd)).toBe(false);
  });
});
