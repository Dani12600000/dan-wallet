import { openDatabaseAsync } from 'expo-sqlite';
import { criarFila, migrar, type Bd } from 'nucleo';

/** Nome neutro: não muda quando a app mudar de nome. */
const FICHEIRO = 'dados.db';

let ligacao: Promise<Bd> | undefined;

/** Abre a base de dados uma só vez e atualiza-a, se for preciso. */
export function abrirBd(): Promise<Bd> {
  ligacao ??= abrir().catch((erro: unknown) => {
    ligacao = undefined;
    throw erro;
  });
  return ligacao;
}

async function abrir(): Promise<Bd> {
  const sqlite = await openDatabaseAsync(FICHEIRO);
  const fila = criarFila();
  const bd: Bd = {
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
  };
  await migrar(bd);
  return bd;
}
