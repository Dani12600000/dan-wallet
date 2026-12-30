import initSqlJs from 'sql.js';
import { criarFila, prepararCopia, type Bd } from 'nucleo';

const sql = initSqlJs();

export interface BdMemoria extends Bd {
  fechar(): void;
}

/** Abre uma cópia só em memória: os dados decifrados nunca passam pelo disco. */
export async function abrirEmMemoria(bytes: Uint8Array): Promise<BdMemoria> {
  const { Database } = await sql;
  // O sql.js escreve por cima dos bytes que recebe, e estes ainda podem ir para o disco.
  const sqlite = new Database(Uint8Array.from(bytes));
  const fila = criarFila();
  const ler = <T>(texto: string, parametros: (string | number | null)[] = []): T[] => {
    const instrucao = sqlite.prepare(texto);
    try {
      instrucao.bind(parametros);
      const linhas: T[] = [];
      while (instrucao.step()) linhas.push(instrucao.getAsObject() as T);
      return linhas;
    } finally {
      instrucao.free();
    }
  };
  const bd: BdMemoria = {
    executar: async (texto) => void sqlite.exec(texto),
    correr: async (texto, parametros = []) => {
      sqlite.run(texto, parametros);
      return ler<{ id: number }>('SELECT last_insert_rowid() AS id')[0]!.id;
    },
    ler: async (texto, parametros) => ler(texto, parametros),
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
  try {
    await prepararCopia(bd);
    return bd;
  } catch (erro) {
    bd.fechar();
    throw erro;
  }
}
