import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ErroVersaoFutura,
  MIGRACOES,
  acrescentarExtra,
  criarDivida,
  desfazer,
  gravarMostrar500,
  gravarRecontagem,
  lerCarteira,
  migrar,
  prepararCopia,
  registarPagamento,
  resumirDados,
  substituirDados,
  type Bd,
} from '../src';
import { abrirBdNode } from './bdNode';

let pasta: string;
let abertas: { fechar(): void }[];
const abrir = (nome: string) => {
  const bd = abrirBdNode(join(pasta, nome));
  abertas.push(bd);
  return bd;
};
beforeEach(() => {
  pasta = mkdtempSync(join(tmpdir(), 'copia-'));
  abertas = [];
});
afterEach(() => {
  for (const bd of abertas) bd.fechar();
  rmSync(pasta, { recursive: true });
});

/** Tudo o que há na base de dados, linha a linha. */
async function despejar(bd: Bd) {
  const tabelas = await bd.ler<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name");
  const dados: Record<string, unknown> = {};
  for (const { name } of tabelas) dados[name] = await bd.ler(`SELECT * FROM ${name} ORDER BY 1, 2`);
  return { tabelas, dados };
}

async function encher(bd: Bd) {
  await migrar(bd);
  await gravarMostrar500(bd, true);
  await gravarRecontagem(bd, { 50000: 1, 2000: 2, 1: 7 }, 10);
  const { dividaId } = await criarDivida(bd, { pessoa: 'João "Zé" Ñ', sentido: 'devem_me', valor: 700, descricao: "d'água", dataLimite: '2027-01-01' }, 20);
  await acrescentarExtra(bd, dividaId, 500, { motivo: 'mais o almoço 🍝' }, 30);
  await registarPagamento(bd, dividaId, 2000, { excessoComoDivida: true }, 40);
  await gravarRecontagem(bd, { 50000: 1, 2000: 1 }, 50);
  // Deixa um número já usado e apagado, que não se deve repetir.
  await desfazer(bd, [(await criarDivida(bd, { pessoa: 'Apagada', sentido: 'eu_devo', valor: 1 }, 60)).acaoId]);
}

it('exportar e voltar a importar: dados exatamente iguais', async () => {
  const original = abrir('original.db');
  await encher(original);
  const antes = await despejar(original);
  copyFileSync(join(pasta, 'original.db'), join(pasta, 'copia.db'));

  const destino = abrir('destino.db');
  await migrar(destino);
  await gravarRecontagem(destino, { 100: 99 }, 1);
  await criarDivida(destino, { pessoa: 'Outra', sentido: 'eu_devo', valor: 5 }, 2);

  const copia = abrir('copia.db');
  await prepararCopia(copia);
  await substituirDados(destino, copia);
  expect(await despejar(destino)).toEqual(antes);
  expect(await resumirDados(destino)).toEqual(await resumirDados(original));
});

it('depois de repor, os números novos continuam os da cópia', async () => {
  const copia = abrir('a.db');
  await encher(copia);
  const destino = abrir('b.db');
  await migrar(destino);
  await substituirDados(destino, copia);
  const nova = { pessoa: 'Ana', sentido: 'devem_me', valor: 1 } as const;
  expect(await criarDivida(destino, nova, 99)).toEqual(await criarDivida(copia, nova, 99));
});

it('se a reposição falhar a meio, ficam os dados que lá estavam', async () => {
  const copia = abrir('a.db');
  await encher(copia);
  const destino = abrir('b.db');
  await migrar(destino);
  await gravarRecontagem(destino, { 500: 4 }, 1);
  const antes = await despejar(destino);
  await destino.executar(`CREATE TRIGGER avaria BEFORE INSERT ON divida_registo BEGIN SELECT RAISE(ABORT, 'avaria'); END`);
  await expect(substituirDados(destino, copia)).rejects.toThrow('avaria');
  expect(await despejar(destino)).toEqual(antes);
  expect(await lerCarteira(destino)).toEqual({ 500: 4 });
});

describe('prepararCopia recusa', () => {
  const mensagem = 'não é uma cópia desta app';

  it('um ficheiro que não é SQLite', async () => {
    writeFileSync(join(pasta, 'x.db'), 'isto é só texto, não uma base de dados'.repeat(50));
    await expect(prepararCopia(abrir('x.db'))).rejects.toThrow(mensagem);
  });

  it('uma base de dados vazia ou de outra app', async () => {
    await expect(prepararCopia(abrir('vazia.db'))).rejects.toThrow(mensagem);
    const outra = abrir('outra.db');
    await outra.executar('CREATE TABLE acao (x); PRAGMA user_version = 1');
    await expect(prepararCopia(outra)).rejects.toThrow(mensagem);
  });

  it('uma cópia com quantidades negativas', async () => {
    const bd = abrir('negativa.db');
    await encher(bd);
    await bd.executar('UPDATE acao_linha SET diferenca = -50 WHERE denominacao = 2000');
    await expect(prepararCopia(bd)).rejects.toThrow(mensagem);
  });

  it('uma cópia de uma versão mais recente, com a explicação certa', async () => {
    const bd = abrir('futura.db');
    await encher(bd);
    await bd.executar(`PRAGMA user_version = ${MIGRACOES.length + 1}`);
    await expect(prepararCopia(bd)).rejects.toThrow(ErroVersaoFutura);
  });
});
