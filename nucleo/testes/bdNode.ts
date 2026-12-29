import { DatabaseSync } from 'node:sqlite';
import { criarFila, type Bd } from '../src';

/** A mesma interface que a app usa, sobre o SQLite do Node. */
export function abrirBdNode(caminho = ':memory:'): Bd & { fechar(): void } {
  const sqlite = new DatabaseSync(caminho);
  const fila = criarFila();
  return {
    executar: async (sql) => sqlite.exec(sql),
    correr: async (sql, parametros = []) => Number(sqlite.prepare(sql).run(...parametros).lastInsertRowid),
    ler: async <T>(sql: string, parametros: (string | number | null)[] = []) =>
      sqlite.prepare(sql).all(...parametros).map((linha) => ({ ...linha })) as T[],
    transacao: (tarefa) =>
      fila(async () => {
        sqlite.exec('BEGIN');
        try {
          const resultado = await tarefa();
          sqlite.exec('COMMIT');
          return resultado;
        } catch (erro) {
          sqlite.exec('ROLLBACK');
          throw erro;
        }
      }),
    fechar: () => sqlite.close(),
  };
}
