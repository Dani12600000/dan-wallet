export type Parametro = string | number | null;

/**
 * O pouco que o núcleo precisa de uma base de dados SQLite. A app implementa-o
 * com o expo-sqlite; os testes, com o SQLite do Node.
 */
export interface Bd {
  /** Corre uma ou mais instruções sem parâmetros. */
  executar(sql: string): Promise<void>;
  /** Corre uma instrução e devolve o id da linha inserida. */
  correr(sql: string, parametros?: Parametro[]): Promise<number>;
  ler<T>(sql: string, parametros?: Parametro[]): Promise<T[]>;
  /**
   * Ou fica tudo gravado, ou nada. As transações correm uma de cada vez.
   * Não se podem abrir umas dentro das outras.
   */
  transacao<T>(tarefa: () => Promise<T>): Promise<T>;
}

/** Fila que impede duas transações de se misturarem na mesma ligação. */
export function criarFila(): <T>(tarefa: () => Promise<T>) => Promise<T> {
  let anterior: Promise<unknown> = Promise.resolve();
  return (tarefa) => {
    const atual = anterior.then(tarefa, tarefa);
    anterior = atual.catch(() => undefined);
    return atual;
  };
}
