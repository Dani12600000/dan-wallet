import { resumir, saoValidas, type Resumo } from '../carteira';
import type { Sentido } from '../dividas';
import type { Bd, Parametro } from './bd';
import { lerCarteira } from './carteira';
import { lerContas, type Conta } from './contas';
import { lerTotaisDividas } from './dividas';
import { MIGRACOES, migrar } from './migracoes';

/** As que existem desde a primeira versão. */
const PRIMEIRAS = ['pessoa', 'acao', 'acao_linha', 'contagem_linha', 'divida', 'divida_registo', 'definicao'] as const;
/** Pela ordem em que têm de ser preenchidas. */
const TABELAS = ['conta', ...PRIMEIRAS, 'recebido'] as const;

export interface ResumoDados {
  carteira: Resumo;
  contas: Conta[];
  dividas: Record<Sentido, number>;
  acoes: number;
  ultimaData: number | null;
}

export async function resumirDados(bd: Bd): Promise<ResumoDados> {
  const [acoes] = await bd.ler<{ n: number; ultima: number | null }>('SELECT COUNT(*) AS n, MAX(data) AS ultima FROM acao');
  return {
    carteira: resumir(await lerCarteira(bd)),
    contas: await lerContas(bd),
    dividas: await lerTotaisDividas(bd),
    acoes: acoes?.n ?? 0,
    ultimaData: acoes?.ultima ?? null,
  };
}

/**
 * Confirma que uma cópia aberta é desta app e está inteira, e atualiza-a para a
 * versão atual. Altera a cópia: abre-a em memória, nunca o ficheiro original.
 */
export async function prepararCopia(copia: Bd): Promise<void> {
  const invalida = () => new Error('Este ficheiro não é uma cópia desta app, ou está danificado.');
  try {
    const [versao] = await copia.ler<{ user_version: number }>('PRAGMA user_version');
    const [estado] = await copia.ler<{ integrity_check: string }>('PRAGMA integrity_check');
    if (!versao?.user_version || estado?.integrity_check !== 'ok') throw invalida();
    // Uma versão futura dá um erro próprio, em migrar.
    if (versao.user_version <= MIGRACOES.length) {
      const nomes = await copia.ler<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'");
      if (!PRIMEIRAS.every((t) => nomes.some((n) => n.name === t))) throw invalida();
    }
  } catch {
    throw invalida();
  }
  await migrar(copia);
  const soltas = await copia.ler('PRAGMA foreign_key_check');
  if (soltas.length > 0 || !saoValidas(await lerCarteira(copia))) throw invalida();
}

/**
 * Troca todos os dados pelos da cópia, já preparada. É uma só transação: se algo
 * falhar, ficam os dados que lá estavam.
 */
export async function substituirDados(bd: Bd, copia: Bd): Promise<void> {
  await bd.transacao(async () => {
    for (const tabela of [...TABELAS].reverse()) await bd.executar(`DELETE FROM ${tabela}`);
    for (const tabela of TABELAS) {
      await copiarTabela(bd, copia, tabela);
    }
    // Os números já usados não se repetem, mesmo os de registos apagados.
    await bd.executar('DELETE FROM sqlite_sequence');
    await copiarTabela(bd, copia, 'sqlite_sequence');
  });
}

async function copiarTabela(bd: Bd, copia: Bd, tabela: string): Promise<void> {
  for (const linha of await copia.ler<Record<string, Parametro>>(`SELECT * FROM ${tabela}`)) {
    const colunas = Object.keys(linha);
    await bd.correr(
      `INSERT INTO ${tabela} (${colunas.join(', ')}) VALUES (${colunas.map(() => '?').join(', ')})`,
      Object.values(linha),
    );
  }
}
