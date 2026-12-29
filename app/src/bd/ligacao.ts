import { deserializeDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { criarFila, migrar, type Bd } from 'nucleo';

/** Nome neutro: não muda quando a app mudar de nome. */
const FICHEIRO = 'dados.db';

export interface BdDaApp extends Bd {
  /** O ficheiro inteiro da base de dados. */
  exportar(): Promise<Uint8Array>;
  fechar(): Promise<void>;
}

let ligacao: Promise<BdDaApp> | undefined;

/** Abre a base de dados uma só vez e atualiza-a, se for preciso. */
export function abrirBd(): Promise<BdDaApp> {
  ligacao ??= abrir().catch((erro: unknown) => {
    ligacao = undefined;
    throw erro;
  });
  return ligacao;
}

async function abrir(): Promise<BdDaApp> {
  const bd = adaptar(await openDatabaseAsync(FICHEIRO));
  await migrar(bd);
  return bd;
}

/** Abre uma cópia em memória, sem tocar nos dados da app nem no ficheiro. */
export async function abrirCopia(bytes: Uint8Array): Promise<BdDaApp> {
  return adaptar(await deserializeDatabaseAsync(bytes));
}

function adaptar(sqlite: SQLiteDatabase): BdDaApp {
  const fila = criarFila();
  return {
    executar: (sql) => sqlite.execAsync(sql),
    correr: async (sql, parametros = []) => (await sqlite.runAsync(sql, parametros)).lastInsertRowId,
    ler: (sql, parametros = []) => sqlite.getAllAsync(sql, parametros),
    // A withExclusiveTransactionAsync abriria outra ligação, sem as chaves
    // estrangeiras ligadas. A fila já garante uma transação de cada vez.
    transacao: <T,>(tarefa: () => Promise<T>) =>
      fila(async () => {
        let resultado!: T;
        await sqlite.withTransactionAsync(async () => {
          resultado = await tarefa();
        });
        return resultado;
      }),
    exportar: () => fila(() => sqlite.serializeAsync()),
    fechar: () => sqlite.closeAsync(),
  };
}
